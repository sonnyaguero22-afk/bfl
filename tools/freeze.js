// Preloaded with node -r: pins the clock (SNAP_NOW, default below) so builds and story facts come out the same on every run
const T = Date.parse(process.env.SNAP_NOW || "2026-12-14T15:10:00Z"), Real = Date;
class Fixed extends Real { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }
global.Date = Fixed;
