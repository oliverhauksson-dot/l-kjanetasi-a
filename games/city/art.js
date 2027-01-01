/* Jurtu City: brings in the pictures and models that were made in Blender. */
import { T, U } from './shade.js?1';
const at = new URL('./art/', import.meta.url).href, tell = { n: 0, all: 7, f: null }, done = (v) => { tell.n++; if (tell.f) tell.f(tell.n / tell.all); return v; };
const pic = async (n) => { const r = await fetch(at + n); if (!r.ok) throw new Error('file ' + n); const b = await r.blob(); try { return done(await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); } catch (e) { const i = new Image(); i.src = at + n; await i.decode(); return done(i); } };
export const TREES = [['plane', 18.79], ['locust', 12.75], ['oak', 20.2], ['spruce', 15.45], ['bush', 5.23]];
export async function load(view, f) {
  tell.f = f; tell.n = 0; const small = view.level === 0, S = small ? 256 : 512, s = small ? 's' : '', [c, n, tc, tn, M, cars] = await Promise.all([pic('walls1' + s + '-c.webp'), pic('walls1' + s + '-n.webp'), pic('trees1' + s + '-c.webp'), pic('trees1' + s + '-n.webp'), fetch(at + 'models1.json').then((r) => { if (!r.ok) throw new Error('file models'); return r.json(); }).then(done), fetch(at + 'cars1.json').then((r) => { if (!r.ok) throw new Error('file cars'); return r.json(); }).then(done)]);
  const gl = view.gl, R = view.R, k = M.layers.length, an = gl.getExtension('EXT_texture_filter_anisotropic'), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: false });
  const stack = (img, srgb) => { // one picture with all walls becomes a stack of pictures, one for each wall
    const t = new T.DataArrayTexture(null, S, S, k), x = gl.createTexture(), lv = Math.log2(S) + 1; R.state.reset(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, x); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, S, S, k); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (let i = 0; i < k; i++) { g.drawImage(img, (i % M.cols) * S, Math.floor(i / M.cols) * S, S, S, 0, 0, S, S); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv); }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(view.level === 2 ? 8 : view.level ? 4 : 2, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); R.state.reset(); const p = R.properties.get(t); p.__webglTexture = x; p.__webglInit = true; t.version = 0; return t;
  };
  U.uC.value = stack(c, true); U.uN.value = stack(n, false); const flat = (img) => { const t = new T.Texture(img); t.premultiplyAlpha = false; t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.colorSpace = T.NoColorSpace; t.needsUpdate = true; return t; };
  const b = Uint8Array.from(atob(M.data), (q) => q.charCodeAt(0)), models = {}; M.data = null;
  for (const m of M.models) { // every point: place (cm), wall, where on the wall, which way it looks, colour
    const d = new DataView(b.buffer, m.at), P = new Int16Array(m.v * 4), V = new Uint16Array(m.v * 2), N = new Int8Array(m.v * 4), C = new Uint8Array(m.v * 4);
    for (let i = 0; i < m.v; i++) { const o = i * 20; P[i * 4] = d.getInt16(o, true); P[i * 4 + 1] = d.getInt16(o + 2, true); P[i * 4 + 2] = d.getInt16(o + 4, true); P[i * 4 + 3] = d.getUint8(o + 6); V[i * 2] = d.getUint16(o + 8, true); V[i * 2 + 1] = d.getUint16(o + 10, true); for (let j = 0; j < 4; j++) { N[i * 4 + j] = d.getInt8(o + 12 + j); C[i * 4 + j] = d.getUint8(o + 16 + j); } }
    models[m.id] = { ...m, P: new T.BufferAttribute(P, 4), V: new T.BufferAttribute(V, 2), N: new T.BufferAttribute(N, 4, true), C: new T.BufferAttribute(C, 4, true), I: new T.BufferAttribute(new Uint16Array(b.buffer.slice(m.at + m.v * 20, m.at + m.v * 20 + (m.i + m.j) * 2)), 1) };
  }
  return { layers: M.layers, models, cars, trees: TREES, treeC: flat(tc), treeN: flat(tn) };
}
