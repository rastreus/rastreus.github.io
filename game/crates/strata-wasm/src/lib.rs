use std::cell::RefCell;
use std::slice;

use strata_core::view::ViewWriter;
use strata_core::{Command, Game};

struct WasmHost {
    game: Option<Game>,
    writer: ViewWriter,
    view_buf: String,
    save_buf: String,
    events_buf: String,
}

impl WasmHost {
    fn show(&mut self, g: Game) {
        self.writer.write_json(&g.state, g.world, &mut self.view_buf);
        self.game = Some(g);
    }
}

thread_local! {
    static HOST: RefCell<WasmHost> = RefCell::new(WasmHost {
        game: None,
        writer: ViewWriter::default(),
        view_buf: String::new(),
        save_buf: String::new(),
        events_buf: String::new(),
    });
}

#[no_mangle]
pub extern "C" fn wasm_alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len.max(1));
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

/// # Safety
/// Caller must pass a pointer and length previously returned by `wasm_alloc`.
#[no_mangle]
pub unsafe extern "C" fn wasm_dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() {
        let _ = Vec::from_raw_parts(ptr, 0, len.max(1));
    }
}

#[no_mangle]
pub extern "C" fn game_init(seed_lo: u32, seed_hi: u32) {
    let seed = (seed_lo as u64) | ((seed_hi as u64) << 32);
    HOST.with(|h| {
        let mut h = h.borrow_mut();
        h.show(Game::new(seed));
        h.events_buf = "{\"sounds\":[],\"events\":[]}".to_string();
    });
}

/// # Safety
/// Caller must pass valid UTF-8 bytes allocated via `wasm_alloc`.
#[no_mangle]
pub unsafe extern "C" fn game_step(ptr: *const u8, len: usize) -> i32 {
    let bytes = slice::from_raw_parts(ptr, len);
    let Ok(cmd_str) = std::str::from_utf8(bytes) else {
        return -1;
    };
    let Ok(cmd) = serde_json::from_str::<Command>(cmd_str) else {
        return -2;
    };
    HOST.with(|h| {
        let mut h = h.borrow_mut();
        let WasmHost { game: Some(g), writer, view_buf, events_buf, .. } = &mut *h else {
            return -3;
        };
        let res = g.step(cmd);
        *events_buf = serde_json::to_string(&res).unwrap_or_else(|_| "{}".to_string());
        writer.write_json(&g.state, g.world, view_buf);
        0
    })
}

#[no_mangle]
pub extern "C" fn game_view_ptr() -> *const u8 {
    HOST.with(|h| h.borrow().view_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn game_view_len() -> usize {
    HOST.with(|h| h.borrow().view_buf.len())
}

#[no_mangle]
pub extern "C" fn game_events_ptr() -> *const u8 {
    HOST.with(|h| h.borrow().events_buf.as_ptr())
}

#[no_mangle]
pub extern "C" fn game_events_len() -> usize {
    HOST.with(|h| h.borrow().events_buf.len())
}

#[no_mangle]
pub extern "C" fn game_save_prepare() -> usize {
    HOST.with(|h| {
        let mut h = h.borrow_mut();
        if let Some(g) = h.game.as_ref() {
            h.save_buf = g.to_save_json();
            h.save_buf.len()
        } else {
            h.save_buf.clear();
            0
        }
    })
}

#[no_mangle]
pub extern "C" fn game_save_ptr() -> *const u8 {
    HOST.with(|h| h.borrow().save_buf.as_ptr())
}

/// # Safety
/// Caller must pass valid UTF-8 JSON bytes allocated via `wasm_alloc`.
#[no_mangle]
pub unsafe extern "C" fn game_load(ptr: *const u8, len: usize) -> i32 {
    let bytes = slice::from_raw_parts(ptr, len);
    let Ok(raw) = std::str::from_utf8(bytes) else {
        return -1;
    };
    let Ok(g) = Game::from_save_json(raw) else {
        return -2;
    };
    HOST.with(|h| {
        let mut h = h.borrow_mut();
        h.show(g);
        h.events_buf = "{\"sounds\":[],\"events\":[\"loaded\"]}".to_string();
    });
    0
}
