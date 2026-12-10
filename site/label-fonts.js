const fonts={
  serif:'italic 800 $px "Playfair Display", Georgia, serif',
  condensed:'800 $px "Barlow Condensed", "Arial Narrow", sans-serif',
  display:'800 $px "Bricolage Grotesque", Arial, sans-serif',
  grotesk:'700 $px "Space Grotesk", Arial, sans-serif',
};

export function labelFont(face,size) {
  return fonts[face].replace('$',String(size));
}
