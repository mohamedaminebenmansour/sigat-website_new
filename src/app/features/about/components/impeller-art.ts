/**
 * The owner's impeller artwork, shared by the About values (values-impeller) and the
 * Home pump (values-pump). Both images are transparent and square, centred on the hub bore;
 * they were matted from the owner's two renders (impeller alone / impeller + water).
 * If you swap them, re-measure the scales below (image half-size ÷ blade-tip radius).
 *
 * The artwork's blade tips hook CLOCKWISE: drawn as-is it must turn counter-clockwise to be
 * backward-curved; drawn MIRRORED it turns clockwise (the Home pump's volute needs clockwise).
 */
export const IMPELLER_SRC = 'assets/impeller.webp';
export const VORTEX_SRC = 'assets/vortex.webp';
export const IMPELLER_IMG_SCALE = 1.0148;
export const VORTEX_IMG_SCALE = 1.1523;
