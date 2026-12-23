import { isIP } from "node:net";

/** Loopback, private, link-local, CGNAT, multicast and reserved IPv4. */
function isPrivateV4(octets: number[]): boolean {
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

/** An IPv6 address as its eight 16-bit groups, or null if it isn't one. */
function ipv6Groups(address: string): number[] | null {
  let text = address.toLowerCase().replace(/%.*$/, "");
  // A dotted IPv4 tail (e.g. ::ffff:127.0.0.1) becomes two groups.
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (tail) {
    const o = tail[1].split(".").map(Number);
    if (o.some((n) => n > 255)) return null;
    text = `${text.slice(0, -tail[1].length)}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string) =>
    part ? part.split(":").map((g) => Number.parseInt(g, 16)) : [];
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  const fill = 8 - head.length - rest.length;
  if (halves.length === 1 ? fill !== 0 : fill < 0) return null;
  const groups = [...head, ...Array(fill).fill(0), ...rest];
  return groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff)
    ? groups
    : null;
}

const v4From = (hi: number, lo: number) => [
  hi >> 8,
  hi & 255,
  lo >> 8,
  lo & 255,
];

/**
 * Whether an address is anything but the public internet. IPv6 forms that
 * carry an IPv4 address (mapped, compatible, NAT64, 6to4) are judged by the
 * IPv4 address inside, so `::ffff:7f00:1` counts as 127.0.0.1.
 */
export function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 4) return isPrivateV4(address.split(".").map(Number));
  const g = ipv6Groups(address);
  if (!g) return true;
  const zeros = (from: number, to: number) =>
    g.slice(from, to).every((n) => n === 0);
  // ::ffff:a.b.c.d (mapped), ::a.b.c.d (compatible, incl. :: and ::1),
  // ::ffff:0:a.b.c.d (translated), 64:ff9b::a.b.c.d (NAT64).
  if (
    (zeros(0, 5) && (g[5] === 0xffff || g[5] === 0)) ||
    (zeros(0, 4) && g[4] === 0xffff && g[5] === 0) ||
    (g[0] === 0x64 && g[1] === 0xff9b && zeros(2, 6))
  ) {
    return isPrivateV4(v4From(g[6], g[7]));
  }
  // 6to4 carries its IPv4 address in groups 1 and 2.
  if (g[0] === 0x2002) return isPrivateV4(v4From(g[1], g[2]));
  return (
    (g[0] & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (g[0] & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (g[0] & 0xffc0) === 0xfec0 || // site-local fec0::/10
    (g[0] & 0xff00) === 0xff00 || // multicast ff00::/8
    (g[0] === 0x2001 && g[1] === 0x0db8) || // documentation
    (g[0] === 0x2001 && g[1] < 0x0200) || // Teredo, benchmarking, ORCHID
    g[0] === 0x0100 // discard 100::/64
  );
}
