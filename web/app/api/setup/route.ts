import { connection } from "next/server";
import { db, getSetting } from "@/lib/server/db";

// Infos publiques affichées avant connexion.
export async function GET() {
  await connection();
  const { count } = db().prepare("SELECT COUNT(*) AS count FROM users").get();
  return Response.json({
    needsAdmin: count === 0,
    registrationOpen: count === 0 || getSetting("registrationOpen", false),
    instanceName: getSetting("instanceName", "Open-Pokko"),
    theme: getSetting("theme", null),
  });
}
