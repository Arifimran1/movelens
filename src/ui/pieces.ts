const urls = import.meta.glob<string>("../assets/pieces/*.svg", { eager: true, query: "?url", import: "default" });

/** A piece's picture, from its FEN letter. */
export const pieceUrl = (letter: string): string =>
  urls[`../assets/pieces/${letter === letter.toUpperCase() ? "w" : "b"}${letter.toUpperCase()}.svg`];

const images = new Map<string, HTMLImageElement>();
export const pieceImage = (letter: string): HTMLImageElement => {
  let image = images.get(letter);
  if (image === undefined) {
    image = new Image();
    image.src = pieceUrl(letter);
    images.set(letter, image);
  }
  return image;
};
