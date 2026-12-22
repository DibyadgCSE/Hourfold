export function Logo({
  height = 24,
  onBlue = false,
}: {
  height?: number;
  onBlue?: boolean;
}) {
  return (
    // An SVG needs no resizing, so next/image adds nothing here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={onBlue ? "/brand/logo-on-blue.svg" : "/brand/logo.svg"}
      alt="Hourfold"
      width={Math.round((height * 1086) / 224)}
      height={height}
      style={{ display: "block" }}
    />
  );
}
