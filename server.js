const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

// Your details
const USER_ID = "sangeetha_11122004";
const EMAIL_ID = "sangeetha_karrolla@srmap.edu.in";
const ROLL_NUMBER = "AP23110011554";

// Serve index.html
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

// Valid edge: X->Y (single uppercase letters), not self-loop
function isValidEdge(s) {
  return /^[A-Z]->[A-Z]$/.test(s) && s[0] !== s[3];
}

app.post("/bfhl", (req, res) => {
  const data = req.body?.data;
  if (!Array.isArray(data)) return res.status(400).json({ error: "Invalid input" });

  const invalid_entries = [];
  const duplicate_edges = [];

  const seenEdges = new Set();
  const usedEdges = []; // edges used for building after removing duplicates

  // Step 1: validate + duplicates
  for (const item of data) {
    const edge = String(item).trim();

    if (!isValidEdge(edge)) {
      invalid_entries.push(edge);
      continue;
    }

    if (seenEdges.has(edge)) {
      if (!duplicate_edges.includes(edge)) duplicate_edges.push(edge);
      continue;
    }

    seenEdges.add(edge);
    const p = edge[0];
    const c = edge[3];
    usedEdges.push([p, c]);
  }

  // Step 2: build children map (multi-parent: first parent wins)
  const children = {};        // parent -> [child...]
  const childHasParent = {};  // child -> parent (first one only)
  const nodes = new Set();

  for (const [p, c] of usedEdges) {
    nodes.add(p);
    nodes.add(c);

    if (childHasParent[c]) continue; // silently discard extra parent edges

    childHasParent[c] = p;
    if (!children[p]) children[p] = [];
    children[p].push(c);
  }

  // Helper: DFS cycle detection in a component
  function hasCycleIn(compNodes) {
    const compSet = new Set(compNodes);
    const state = {}; // 0/undefined unvisited, 1 visiting, 2 done
    let cycle = false;

    function dfs(u) {
      if (cycle) return;
      if (state[u] === 1) { cycle = true; return; }
      if (state[u] === 2) return;

      state[u] = 1;
      const kids = children[u] || [];
      for (const v of kids) if (compSet.has(v)) dfs(v);
      state[u] = 2;
    }

    for (const n of compNodes) dfs(n);
    return cycle;
  }

  // Step 3: find connected components (treat edges as undirected for grouping)
  const parentsOf = {}; // child -> [parents...]
  for (const p of Object.keys(children)) {
    for (const c of children[p]) {
      if (!parentsOf[c]) parentsOf[c] = [];
      parentsOf[c].push(p);
    }
  }

  const visited = new Set();
  const components = [];

  for (const start of nodes) {
    if (visited.has(start)) continue;

    const q = [start];
    const comp = [];

    while (q.length) {
      const u = q.shift();
      if (visited.has(u)) continue;
      visited.add(u);
      comp.push(u);

      for (const v of (children[u] || [])) q.push(v);
      for (const v of (parentsOf[u] || [])) q.push(v);
    }

    components.push(comp);
  }

  // Helpers for building tree + depth
  function buildTree(u) {
    const obj = {};
    for (const v of (children[u] || [])) obj[v] = buildTree(v);
    return obj;
  }

  function depth(u) {
    const kids = children[u] || [];
    if (kids.length === 0) return 1;
    let best = 0;
    for (const v of kids) best = Math.max(best, depth(v));
    return 1 + best;
  }

  // Step 4: build hierarchies
  const hierarchies = [];

  for (const comp of components) {
    comp.sort(); // for lexicographic root choice

    // root = node that never appears as a child; if none, lexicographically smallest
    let root = "";
    for (const n of comp) {
      if (!childHasParent[n]) { root = n; break; }
    }
    if (!root) root = comp[0];

    const cycle = hasCycleIn(comp);

    if (cycle) {
      hierarchies.push({ root, tree: {}, has_cycle: true });
    } else {
      hierarchies.push({ root, tree: { [root]: buildTree(root) }, depth: depth(root) });
    }
  }

  // Summary
  const trees = hierarchies.filter(h => !h.has_cycle);
  const cycles = hierarchies.filter(h => h.has_cycle);

  let largest_tree_root = "";
  if (trees.length) {
    trees.sort((a, b) => (b.depth - a.depth) || a.root.localeCompare(b.root));
    largest_tree_root = trees[0].root;
  }

  return res.json({
    user_id: USER_ID,
    email_id: EMAIL_ID,
    college_roll_number: ROLL_NUMBER,
    hierarchies,
    invalid_entries,
    duplicate_edges,
    summary: {
      total_trees: trees.length,
      total_cycles: cycles.length,
      largest_tree_root
    }
  });
});

app.listen(3000, () => console.log("Server running on port 3000"));