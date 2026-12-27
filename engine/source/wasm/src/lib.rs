//! tinyasr for the browser: the C API of the crate (tinyasr_load, tinyasr_session_*, tinyasr_file_*) plus buffers that
//! JavaScript can fill (audio, model bytes, NUL-terminated strings).
#![allow(unsafe_code)]

pub use tinyasr;

/// n bytes, 16-byte aligned (f32 audio and model files fit).
#[unsafe(no_mangle)]
pub extern "C" fn tinyasr_alloc(n: usize) -> *mut u8 {
    let l = core::alloc::Layout::from_size_align(n.max(1), 16).unwrap();
    // SAFETY: the layout has a nonzero size.
    unsafe { std::alloc::alloc(l) }
}

/// # Safety: p came from tinyasr_alloc(n).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tinyasr_dealloc(p: *mut u8, n: usize) {
    let l = core::alloc::Layout::from_size_align(n.max(1), 16).unwrap();
    unsafe { std::alloc::dealloc(p, l) }
}

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    /// performance.now() in seconds, given by the page (imports.env.now).
    fn now() -> f64;
    /// Optional streaming reader for `tinyasr_load_stream`: fills `dst[..len]` from `.tzf` byte offset `off`.
    /// Returns nonzero on success, 0 on error.
    fn read_asr(off: u32, dst: *mut u8, len: usize) -> i32;
}

/// Load models while streaming `.tzf` tensors on demand via `imports.env.read_asr(off, dst, len)`.
/// Avoids holding the full raw `.tzf` file inside WASM linear memory alongside the packed model.
///
/// # Safety
/// `vad` must point to `vad_len` readable bytes, and `err` must be null or point to `err_len` writable bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tinyasr_load_stream(
    asr_len: usize,
    vad: *const u8,
    vad_len: usize,
    err: *mut core::ffi::c_char,
    err_len: usize,
) -> *mut tinyasr::Models {
    let vad_slice = if vad.is_null() {
        Err("no VAD model")
    } else {
        Ok(unsafe { core::slice::from_raw_parts(vad, vad_len) })
    };
    let res = vad_slice.and_then(|vad_bytes| {
        tinyasr::Models::load_reader(
            asr_len as u64,
            |off, dst| {
                let off32 = u32::try_from(off).map_err(|_| "model file: offset overflow")?;
                let ok = unsafe { read_asr(off32, dst.as_mut_ptr(), dst.len()) };
                if ok != 0 { Ok(()) } else { Err("model file: read_asr failed") }
            },
            vad_bytes,
        )
    });
    match res {
        Ok(m) => Box::into_raw(Box::new(m)),
        Err(msg) => {
            if !err.is_null() && err_len > 0 {
                let mut n = msg.len().min(err_len - 1);
                while !msg.is_char_boundary(n) {
                    n -= 1;
                }
                unsafe {
                    core::ptr::copy_nonoverlapping(msg.as_ptr(), err as *mut u8, n);
                    *err.add(n) = 0;
                }
            }
            core::ptr::null_mut()
        }
    }
}

extern "C" fn clock() -> f64 {
    // SAFETY: a plain JavaScript function without arguments.
    unsafe { now() }
}

/// The clock to pass to tinyasr_session_new (a function pointer: its table index in wasm).
#[unsafe(no_mangle)]
pub extern "C" fn tinyasr_clock() -> extern "C" fn() -> f64 {
    clock
}

/// Threads (the build with atomics, `tinyasr-mt.wasm`): the page's Web Workers run the same module on the shared
/// memory, each with its own stack and thread-local storage; tinyasr's steps go to them through the host parallel-for
/// of the C API (tinyasr_set_parallel_for).
#[cfg(target_feature = "atomics")]
mod threads {
    use core::ffi::c_void;

    /// tinyasr.h: void task(void *ctx, size_t i).
    type Task = unsafe extern "C" fn(ctx: *mut c_void, i: usize);

    #[link(wasm_import_module = "env")]
    unsafe extern "C" {
        /// The page's parallel-for: task(ctx, i) for every i in 0..n on its workers and this thread (task: its table
        /// index), returning once all have run.
        fn parallel_for(n: usize, task: usize, ctx: *mut c_void);
    }

    unsafe extern "C" fn host(_user: *mut c_void, n: usize, task: Task, ctx: *mut c_void) {
        // SAFETY: the page runs every task and returns only when all are done, while ctx is alive.
        unsafe { parallel_for(n, task as usize, ctx) }
    }

    /// The parallel-for to pass to tinyasr_set_parallel_for.
    #[unsafe(no_mangle)]
    pub extern "C" fn tinyasr_web_parallel_for() -> unsafe extern "C" fn(*mut c_void, usize, Task, *mut c_void) {
        host
    }

    /// A worker's share of a step: task(ctx, i) (task, ctx: as parallel_for got them).
    ///
    /// # Safety
    /// task and ctx came from a parallel_for that has not returned yet.
    #[unsafe(no_mangle)]
    pub unsafe extern "C" fn tinyasr_web_task(task: usize, ctx: *mut c_void, i: usize) {
        // SAFETY: task is the table index of a Task (above).
        let task: Task = unsafe { core::mem::transmute::<usize, Task>(task) };
        unsafe { task(ctx, i) }
    }
}
