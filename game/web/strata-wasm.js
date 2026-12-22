/* strata-wasm.js — zero-dependency loader for the compiled Strata WASM core. */
(function () {
  var encoder = new TextEncoder();
  var decoder = new TextDecoder('utf-8');

  async function instantiate(url) {
    var imports = {};
    if (WebAssembly.instantiateStreaming) {
      try {
        var streamed = await WebAssembly.instantiateStreaming(fetch(url), imports);
        return streamed.instance;
      } catch (e) {
        // Fallback when server sends a non-wasm MIME type (e.g. python3 -m http.server).
      }
    }
    var resp = await fetch(url);
    if (!resp.ok) throw new Error('Failed to fetch WASM: ' + resp.status);
    var buf = await resp.arrayBuffer();
    var instantiated = await WebAssembly.instantiate(buf, imports);
    return instantiated.instance;
  }

  function readString(memory, ptr, len) {
    if (!len) return '';
    return decoder.decode(new Uint8Array(memory.buffer, ptr, len));
  }

  function writeString(exports, memory, str) {
    var bytes = encoder.encode(str);
    var ptr = exports.wasm_alloc(bytes.length);
    new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
    return { ptr: ptr, len: bytes.length };
  }

  window.StrataWasm = {
    load: async function (url) {
      var instance = await instantiate(url);
      var ex = instance.exports;
      var mem = ex.memory;

      return {
        init: function (seed) {
          var s = BigInt(seed == null ? 42 : seed);
          var lo = Number(s & 0xffffffffn);
          var hi = Number((s >> 32n) & 0xffffffffn);
          ex.game_init(lo >>> 0, hi >>> 0);
          return this.view();
        },
        step: function (cmd) {
          var payload = typeof cmd === 'string' ? cmd : JSON.stringify(cmd);
          var buf = writeString(ex, mem, payload);
          var rc = ex.game_step(buf.ptr, buf.len);
          ex.wasm_dealloc(buf.ptr, buf.len);
          if (rc !== 0) {
            throw new Error('strata game_step failed (' + rc + ') for ' + payload);
          }
          var evJson = readString(mem, ex.game_events_ptr(), ex.game_events_len());
          return {
            events: evJson ? JSON.parse(evJson) : { sounds: [], events: [] },
            view: this.view()
          };
        },
        view: function () {
          var raw = readString(mem, ex.game_view_ptr(), ex.game_view_len());
          return raw ? JSON.parse(raw) : null;
        },
        save: function () {
          var len = ex.game_save_prepare();
          if (!len) return '';
          return readString(mem, ex.game_save_ptr(), len);
        },
        load: function (saveJson) {
          var buf = writeString(ex, mem, saveJson);
          var rc = ex.game_load(buf.ptr, buf.len);
          ex.wasm_dealloc(buf.ptr, buf.len);
          if (rc !== 0) return null;
          return this.view();
        }
      };
    }
  };
})();
