import { authed } from "@/lib/server/api";
import { listRecipes } from "@/lib/server/recipes";

// Les outils fabriqués par les Poks de l'utilisateur.
export const GET = authed(({ user }) => Response.json({ recipes: listRecipes(user.id) }));
