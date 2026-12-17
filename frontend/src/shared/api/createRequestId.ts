export function createRequestId() {
  try {
    return crypto.randomUUID()
  } catch {
    // Older WebViews and insecure contexts may not expose randomUUID.
    return null
  }
}
