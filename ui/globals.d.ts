// What the scripts in this folder get from outside: data/*.js, store.js, logic.js and preload.js.
declare const TeaStore: typeof import("../store.js");
declare const TeaLogic: typeof import("../logic.js");
interface Window { TEAS: any[]; MIXES: any[]; CAUTIONS: any[]; PRODUCT_IMAGES: string[]; BIRDS: Record<string, { name: string; mp3: string }>; desktop?: any }
