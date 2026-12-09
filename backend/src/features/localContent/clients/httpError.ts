/** Vendor HTTP error helper — non-2xx → `Error("<vendor> <status>: <first 300 chars>")`. */
export async function readVendorError(vendor: string, res: Response): Promise<Error> {
  const body = await res.text().catch(() => "");
  return new Error(`${vendor} ${res.status}: ${body.slice(0, 300)}`);
}
