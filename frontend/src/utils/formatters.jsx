export function formatMetric(value, unit = "") {
  return value == null
    ? "N/A"
    : `${Number(value).toFixed(2)}${unit}`;
}

export function toTimestamp(value) {
  if (!value) return null;

  const hasTimezone =
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);

  const normalized = hasTimezone
    ? value
    : `${value}Z`;

  const timestamp = Date.parse(normalized);

  return Number.isNaN(timestamp)
    ? null
    : timestamp;
}

export function formatTimestamp(
  timestamp,
  includeDate = true
) {
  if (
    timestamp == null ||
    !Number.isFinite(timestamp)
  ) {
    return "N/A";
  }

  const options = {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  };

  if (includeDate) {
    options.day = "2-digit";
    options.month = "short";
    options.year = "numeric";
  }

  return new Date(timestamp).toLocaleString(
    "en-IN",
    options
  );
}

export function formatDateTime(value) {
  return formatTimestamp(toTimestamp(value));
}