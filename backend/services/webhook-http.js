const dns = require("node:dns/promises");
const https = require("node:https");
const { isIP, BlockList } = require("node:net");
const { createHmac } = require("node:crypto");

const reserved = new BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["168.63.129.16", 32], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3ffe::", 16], ["3fff::", 20],
]) reserved.addSubnet(ip, bits, isIP(ip) === 6 ? "ipv6" : "ipv4");
const unicast = new BlockList();
unicast.addSubnet("2000::", 3, "ipv6");

function publicAddress(ip) {
  if (isIP(ip) === 4) return !reserved.check(ip);
  return isIP(ip) === 6 && !ip.includes("%") && unicast.check(ip, "ipv6") && !reserved.check(ip, "ipv6");
}

const invalid = () => new Error("Use a public HTTPS address on port 443.");
async function destination(value, signal = AbortSignal.timeout(10000), lookup = dns.lookup) {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\/[^/@?#\\\s]+(?:[/?][^#\\\s]*)?$/i.test(value)) throw invalid();
  const url = new URL(value);
  if (url.port || url.username || url.password) throw invalid();
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) {
    if (!publicAddress(host)) throw invalid();
    return { url, address: host };
  }
  let abort;
  const timeout = new Promise((_, reject) => {
    abort = () => reject(invalid());
    signal.addEventListener("abort", abort, { once: true });
  });
  try {
    signal.throwIfAborted();
    const records = await Promise.race([lookup(host, { all: true }), timeout]);
    if (!records.length || records.some(record => !publicAddress(record.address))) throw invalid();
    return { url, address: records[0].address };
  } finally { signal.removeEventListener("abort", abort); }
}

async function postWebhook(value, secret, event, { lookup, request = https.request } = {}) {
  const signal = AbortSignal.timeout(10000);
  const { url, address } = await destination(value, signal, lookup);
  const body = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Promise((resolve, reject) => {
    // Keep the original TLS hostname but never resolve it again or reuse another socket.
    const req = request(url, {
      method: "POST", signal, agent: false, autoSelectFamily: false,
      lookup: (_, options, done) => done(null, address, isIP(address)),
      headers: {
        "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body),
        "X-Unified-Event": event.type, "X-Unified-Delivery": event.id,
        "X-Unified-Signature": `t=${t},v1=${signature}`,
      },
    }, response => {
      resolve(response.statusCode);
      response.destroy(); // No redirects or response bodies.
    });
    req.on("error", reject);
    req.end(body);
  });
}

module.exports = { publicAddress, destination, postWebhook };
