export function normalizeOutput(value, exactWhitespace = false) {
  let output = String(value ?? "").replace(/\r\n?/g, "\n");
  if (exactWhitespace) return output;
  output = output.replace(/[\t ]+$/gm, "");
  return output.endsWith("\n") ? output.slice(0, -1) : output;
}

export function outputsMatch(expected, actual, exactWhitespace = false) {
  return normalizeOutput(expected, exactWhitespace) === normalizeOutput(actual, exactWhitespace);
}