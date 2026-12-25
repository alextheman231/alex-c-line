import { VersionNumber } from "@alextheman/utility";

function maybeFormatStringAsVersionNumber(value: string) {
  try {
    return new VersionNumber(value).format({ omitPrefix: false });
  } catch {
    return value;
  }
}

export default maybeFormatStringAsVersionNumber;
