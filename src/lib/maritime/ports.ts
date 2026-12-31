import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const PORT_ASSET_MANIFEST: Record<string, string> = {
  "bpcl-cargo-jetty/tarrifs.md": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "bpcl-liquid-cargo-jetty/BPCL Liquid Cargo Jetty SOR.md": "d912279df5d2c65dec94e8d18c20c3490ff796971086142dbd7f4aed81aa58b5",
  "bpcl-liquid-cargo-jetty/Lighterage.md": "ba0a6d9723f3163d019f430cea6e631f67a94cddeaad10d323507056e9222cd4",
  "dighi/dighi-pilotage-fuel-surcharge-2026-06.md": "861f1fee112d6e52930e49767f4eb12dd4b80c148547a2d87dc4cca307b84a8c",
  "dighi/estimating-notes.md": "f04fe5f547ec60db3455c1fb97992620b98e9cfe7f3959956b831be1847b3b46",
  "gateway-terminals-india-pvt-ltd/gti-tariff-2026-05.md": "9fc8a94933f048c290ba9c8f6950d67963b06b452e0c8b05d5d7cebe9844e35b",
  "haldia-kolkata/estimating-notes.md": "930472161adbf7e9b0228499a7532f9bc293ea618b14d04bca31a50e9b2f4a1d",
  "haldia-kolkata/haldia-kolkata-sor.md": "6af5a50e61a9aa55cf5f414ac25fb7c2a4a8e08ed83fc327cd28f1ab1f88f9ac",
  "ictpl/tarrifs.md": "7ca136466f49d534dcb2fcc3c4e6e3ac33bf3a04959105fe227c298edfb2804f",
  "jaigarh/estimating-notes.md": "d27850ba96a29a457f8c46b3901b9af40aedfc4cbd2a6cc235ac8020ea955f7c",
  "jaigarh/jaigarh-berthing-policy-2022-08.md": "c414b8beb230a2b51a82f23bf676c540df3572fd2781c4886cb9708c18b32141",
  "jaigarh/jaigarh-tariff-2026-05.md": "42d2272cb4e4590e447c51644562405b3eef3c4459e6a55fcae871056b5360e6",
  "jawahar-nehru-port-authority-jnpa/estimating-notes.md": "c04bba005387eceb76df406388c64b55a145f3919a7df6356faab0199aad62a4",
  "jawahar-nehru-port-authority-jnpa/jnpa-berthing-guidelines-2026-06.md": "b83ef873a367b09f10df8d7af1a0545ca11671a43b35599faf57beae540c1aab",
  "jawahar-nehru-port-authority-jnpa/jnpa-sor-2026-05.md": "d062681e1f29c7deb5d5f678fc9d933824ba895b05dcdbdd919dde879bac678d",
  "jsw-jnpt-liquid-terminal/jsw-jnpt-liquid-sor-2024-11.md": "d21cc3ed4d0124919c89fd122dfab861d4a821e87f415dcdfb17ca88a4e900b5",
  "kandla/estimating-notes.md": "5e44ba3e6515d42e451415f4733c62d987892b8d2f3276a87895286d9e7bba72",
  "kandla/kandla-sor-2026-05.md": "8382943c96d43d4a68f93fcf09bd8e624786b89d79f1a758d4483f7bb28c01db",
  "konkan-lng-ltd/tarrifs.md": "afdcb2f108b9b26e58ff525fa5c5a609c3ddeb3c1d9233d6f14c198f29fb7b2e",
  "lighthouse-dues.md": "6a4cba052c6814cfc2dedc2b9c5fc365fdc2b869bc3b91d3930d0262ac903d54",
  "mumbai-container-terminal/bmct-sor-2026-04.md": "e8395629b9c9e3fbcd76618b259806ba4faee7d22f51e9f2d2facbecbcb94c4a",
  "mumbai-cruise-terminal/tarrifs.md": "15499f3ed840a5767e9a1574789f4b3c20c8f9512187aafbd828c95b76f07ab6",
  "mumbai/estimating-notes.md": "5a9bec263be1f143e19d8f11fc47cb7e91045d0e6f292107d065e967ade620e6",
  "mumbai/mumbai-berthing-policy-2020.md": "36a5826728c11bb99ef09e1f50c26dadcb5ead0ea35bc56497bfbc7964cc75a0",
  "mumbai/mumbai-pilotage-2024-03.md": "6c9bcd6672dbbc17fca90a3084d72c232b731f46eded33c00a74ad3c2f6d2fd2",
  "mumbai/mumbai-sor-2026-05.md": "a987717c3b3d459fabbcb96c3ba26fc712ba97ede18f34651565f55f0f2ec8d7",
  "mundra/estimating-notes.md": "f2e6e620b93bcb26873b22c6e6668e1cfad18a798446c329863afe285dc9d619",
  "mundra/mundra-tariff-2026-06.md": "0fa4c3a9a5e5833c6e54e8044ee742a395cdbca2b9dd85857bdb9cf0559a9df9",
  "new-mangalore/estimating-notes.md": "ad6767494799a28c79d3d90dede9a513a6ed9ca2df82a12db1c3f821df0114e9",
  "new-mangalore/new-mangalore-sor-2026-05.md": "d4d322d45e40cac798a3fc69ec186002aea2cdac1aa996f4c2eca387fdd179e2",
  "nhava-sheva-freeport-terminal/nsft-tariff-2026-05.md": "75e0461060e6b05acfa7a25719535a0f4521cc6c030d5cf104ee750d5990486b",
  "nhava-sheva-gateway-terminal/nsigt-sor-2026-04.md": "2f0e1c93efeb2d4d140122ff5d433632e1b81ba683232988b3eefd2cb34529f7",
  "nhava-sheva-international-container-terminal/nsict-sor-2026-05.md": "cd446706661d85f6be11d53b4d1f055743c28811dac1e6384d5c3e213bf5c5fe",
  "paradip/estimating-notes.md": "0266518d84c6d7a597da491369bb3d7223b24aca0bcf6e30c021a6c2d3aa6f94",
  "paradip/paradip-sor-2026-05.md": "680e0c1c7c3bd7c4c318faa94e29e2c8251b2eb1e26747219e9ce2d664def60f",
  "ranpar-finolex/estimating-notes.md": "0bc7ed39bc30e10deb30aa16abeafed6848cbae81ec07c2a75f622d9c2429f60",
  "ranpar-finolex/tarrifs.md": "7d5828bb7f40ec67140c6bd897e7fc697c429335942f57da8f84da68a50332e7",
  "redi/tarrifs.md": "92cd1ca905b6024a05de48062a1776b164f6a8d5d9a513344422936917838006",
  "visakhapatnam/estimating-notes.md": "6af532f94976046a69aa020493278bf4531b6798f0cd45991d9503d1cb811f05",
  "visakhapatnam/visakhapatnam-sor-2023-04.md": "2aca37cb03dda6865e82a1fabd8bdf175235d05df7028cc2bf523283b782e1f9",
};

const VERIFICATION_MARKERS = /<!-- (?:\/?visual|text-layer: [\s\S]*?) -->/g;
/** Passages a newer or more specific document replaces stay in the transcription but are not shown to the agent. */
const OMITTED = /<!-- omitted: ([\s\S]*?) -->[\s\S]*?<!-- \/omitted -->/g;
/**
 * What the agent reads where a passage was cut, so a gap never looks like a missing rule. The transcriber's reason
 * names files, pages and sections, which stay out of model context: only whether it points at another document survives.
 */
const omittedNote = (reason: string) => reason.includes(".md")
  ? "*[Passage omitted: another document in this folder covers this subject and takes precedence. Read the rule there.]*"
  : "*[Passage omitted: this document repeats or replaces it elsewhere.]*";

export const SUPPORTED_PORTS = [...new Set(
  // National schedules live at the root and are not port choices.
  Object.keys(PORT_ASSET_MANIFEST).filter(relative => relative.includes("/")).map(relative => relative.split("/")[0]!),
)].sort();

export async function loadPortTariffDocuments(slug?: string): Promise<{ path: string; contents: string }[]> {
  if (slug !== undefined && !SUPPORTED_PORTS.includes(slug)) throw new Error("Unsupported port identifier.");
  const entries = Object.entries(PORT_ASSET_MANIFEST)
    .filter(([relative]) => slug === undefined || relative.startsWith(`${slug}/`))
    .sort(([left], [right]) => left.localeCompare(right));
  const documents = await Promise.all(entries.map(async ([relative, expectedHash]) => {
    const contents = await readFile(path.join(process.cwd(), "data", "ports", relative));
    const actualHash = createHash("sha256").update(contents).digest("hex");
    if (actualHash !== expectedHash) throw new Error(`Tariff asset checksum mismatch: ${relative}`);
    // Visual-check and text-layer markers only serve verification (scripts/ports/verify.ts); page markers stay for citations.
    // Keep publisher URLs, original filenames and verification notes out of model context.
    const body = contents.toString("utf8").replace(OMITTED, (_, reason: string) => omittedNote(reason)).replace(VERIFICATION_MARKERS, "")
      .replace(/^> (?:Issuer|Original):.*$/gm, "").replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
    return { path: `/ports/${relative}`, contents: body };
  }));
  return documents;
}

