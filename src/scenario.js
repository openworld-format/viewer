// OpenWorld Viewer — the scenario: quests, nodes and the clues between them (SPEC.md §12).
// Shared by the viewer and by linters (imported as a module or loaded as a classic <script>):
// it only defines globalThis.DMScenario.
"use strict";

(function (root) {
  const RULE = 3; // the Three Clue Rule

  // `byId`: Map id -> object, template instances already resolved
  function index(byId) {
    const live = [...byId.values()].filter((o) => !o.template);
    const quests = live.filter((o) => o.type === "quest");
    const nodes = live.filter((o) => o.type === "node");
    const clues = live.filter((o) => o.type === "clue");
    const get = (id) => byId.get(id);

    const subQuests = new Map(); // quest id -> child quests
    for (const q of quests) if (q.parent) {
      if (!subQuests.has(q.parent)) subQuests.set(q.parent, []);
      subQuests.get(q.parent).push(q);
    }
    const nodesAt = new Map(); // location id -> nodes that take place there
    for (const n of nodes) for (const l of n.locations || []) {
      if (!nodesAt.has(l)) nodesAt.set(l, []);
      nodesAt.get(l).push(n);
    }

    // §12.3: its `node`; else the node it sits in; else the one node that takes place where it is,
    // looking at its location, then that location's parents
    function nodeOf(clue) {
      if (clue.node) return { node: clue.node, reason: null };
      const seen = new Set();
      let o = clue.parent ? get(clue.parent) : null;
      let places = null;
      while (o && !seen.has(o.id)) {
        seen.add(o.id);
        if (o.type === "node") return { node: o.id, reason: null };
        if (o.type === "location") { places = [o.id]; break; }
        if (o.type === "passage") { places = [o.a, o.b]; break; }
        o = o.parent ? get(o.parent) : null;
      }
      if (!places) return { node: null, reason: "nowhere" };
      // walk up from each place, level by level, until some node takes place there
      let level = places;
      const visited = new Set();
      while (level.length) {
        const found = new Set();
        for (const id of level) for (const n of nodesAt.get(id) || []) found.add(n.id);
        if (found.size === 1) return { node: [...found][0], reason: null };
        if (found.size > 1) return { node: null, reason: "ambiguous", candidates: [...found] };
        level.forEach((id) => visited.add(id));
        level = [...new Set(level.map((id) => get(id)?.parent).filter((p) => p && !visited.has(p)))];
      }
      return { node: null, reason: "none" };
    }

    const clueNode = new Map(); // clue id -> { node, reason }
    const cluesIn = new Map(); // node id -> clues found there
    const cluesTo = new Map(); // node id -> clues leading there
    const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (const c of clues) {
      const r = nodeOf(c);
      clueNode.set(c.id, r);
      if (r.node) push(cluesIn, r.node, c);
      for (const t of c.leads_to || []) push(cluesTo, t, c);
    }

    // a quest and every quest nested in it
    const questTree = (id) => [id, ...(subQuests.get(id) || []).flatMap((q) => questTree(q.id))];
    // a node needs three clues leading to it, unless the quest starts there or it comes to the players
    const exempt = (n) => !!(n.start || n.proactive);
    const incoming = (id) => (cluesTo.get(id) || []).filter((c) => clueNode.get(c.id)?.node !== id);
    const short = (n) => !exempt(n) && incoming(n.id).length < RULE;

    return { quests, nodes, clues, subQuests, nodesAt, clueNode, cluesIn, cluesTo, questTree, exempt, incoming, short, RULE,
      topQuests: quests.filter((q) => !q.parent) };
  }

  root.DMScenario = { index, RULE };
})(globalThis);
