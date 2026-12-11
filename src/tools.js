// Tools a Pok can call. Those with `approval: true` only run once the user says yes.

const object = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });

export const TOOLS = {
  current_time: {
    description: "Current date and time.",
    parameters: object(),
    run: () => new Date().toString(),
  },
  remember: {
    description: "Save a fact to remember across conversations.",
    parameters: object({ text: { type: "string" } }, ["text"]),
    run({ text }, { db, pok }) {
      const clean = String(text ?? "").trim().slice(0, 500);
      if (!clean) throw new Error("Nothing to remember.");
      const { lastInsertRowid } = db.prepare("INSERT INTO memories (pok, text) VALUES (?, ?)").run(pok.name, clean);
      return `Saved as memory #${lastInsertRowid}.`;
    },
  },
  forget: {
    description: "Delete a memory by its number. Needs the user's approval.",
    parameters: object({ id: { type: "integer" } }, ["id"]),
    approval: true,
    run({ id }, { db, pok }) {
      const { changes } = db.prepare("DELETE FROM memories WHERE id = ? AND pok = ?").run(Number(id), pok.name);
      if (!changes) throw new Error("No such memory.");
      return "Forgotten.";
    },
  },
};

export const definitions = (tools) =>
  Object.entries(tools).map(([name, t]) => ({ type: "function", function: { name, description: t.description, parameters: t.parameters } }));

// Always resolves to a string for the model, errors included.
export async function runTool(tools, call, context) {
  const tool = Object.hasOwn(tools, call.name) ? tools[call.name] : null;
  if (!tool) return `Error: unknown tool "${call.name}".`;
  try {
    const args = JSON.parse(call.arguments || "{}");
    // No approver means no: a sensitive tool never runs by default.
    if (tool.approval && !(await context.approve?.(call.name, args))) return "The user refused. Nothing was done.";
    return String(await tool.run(args, context)).slice(0, 12_000);
  } catch (error) {
    return `Error: ${error.message}`;
  }
}
