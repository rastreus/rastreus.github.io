//! The decision matrix: every optional decision in Strata, declared as data in
//! `assets/graph/*.graph` and run by the one engine in here.
//!
//! The fixed story (the twelve beats) lives in `dialogue.rs`. The graph is
//! woven around it at three kinds of anchor: marks on the ground, extra
//! answers grafted onto existing conversations, and creatures spoken to
//! mid-battle. It can push the story forward; it has no means to pull it back.

pub mod engine;
pub mod model;
pub mod parse;
pub mod seed;

use std::collections::BTreeSet;
use std::sync::OnceLock;

pub use engine::*;
pub use model::*;

const FILES: &[(&str, &str)] = &[
    ("shallows.graph", include_str!("../../assets/graph/shallows.graph")),
    ("grown.graph", include_str!("../../assets/graph/grown.graph")),
    ("stone.graph", include_str!("../../assets/graph/stone.graph")),
    ("deep.graph", include_str!("../../assets/graph/deep.graph")),
    ("sky.graph", include_str!("../../assets/graph/sky.graph")),
    ("rim.graph", include_str!("../../assets/graph/rim.graph")),
    ("creatures.graph", include_str!("../../assets/graph/creatures.graph")),
    ("roads.graph", include_str!("../../assets/graph/roads.graph")),
    ("endings.graph", include_str!("../../assets/graph/endings.graph")),
];

/// The whole graph, parsed once.
pub fn graph() -> &'static Graph {
    static GRAPH: OnceLock<Graph> = OnceLock::new();
    GRAPH.get_or_init(|| {
        let mut g = Graph::default();
        for (name, raw) in FILES {
            if let Err(e) = parse::parse_into(&mut g, name, raw) {
                panic!("embedded graph must be valid: {e}");
            }
        }
        g
    })
}

impl Graph {
    pub fn hub(&self, id: &str) -> Option<&Hub> {
        self.hubs.iter().find(|h| h.id == id)
    }

    pub fn ending(&self, id: &str) -> Option<&Ending> {
        self.endings.iter().find(|e| e.id == id)
    }

    pub fn census(&self) -> Census {
        let mut c = Census {
            hubs: self.hubs.len(),
            endings: self.endings.len(),
            ..Census::default()
        };
        let mut flags = BTreeSet::new();
        for h in &self.hubs {
            match h.anchor {
                Anchor::Mark { .. } => c.marks += 1,
                Anchor::Graft { .. } => c.grafts += 1,
                Anchor::Creature(_) => c.creatures += 1,
            }
            c.optional_hubs += h.optional as usize;
            c.conditions += h.when.literals().count();
            for n in &h.nodes {
                c.nodes += 1;
                for ch in &n.choices {
                    c.edges += 1;
                    c.arcs += ch.target.arcs();
                    c.conditions += ch.cond.literals().count();
                    c.effects += ch.effects.len();
                    for e in &ch.effects {
                        if let Effect::Flag(f) = e {
                            flags.insert(f.as_str());
                        }
                    }
                }
            }
        }
        c.conditions += self
            .endings
            .iter()
            .map(|e| e.when.literals().count())
            .sum::<usize>();
        c.flags = flags.len();
        c
    }

    /// Graphviz source, for looking at the whole thing at once.
    pub fn to_dot(&self) -> String {
        let mut out = String::from("digraph strata {\n  rankdir=LR;\n  node [shape=box];\n");
        for h in &self.hubs {
            out.push_str(&format!(
                "  subgraph \"cluster_{}\" {{ label=\"{}\";\n",
                h.id, h.title
            ));
            for n in &h.nodes {
                out.push_str(&format!("    \"{0}/{1}\" [label=\"{1}\"];\n", h.id, n.id));
            }
            out.push_str("  }\n");
            for n in &h.nodes {
                for c in &n.choices {
                    let label = c.label.replace('"', "\\\"");
                    let mut to = c.target.nodes();
                    let done = format!("{}/done", h.id);
                    if to.is_empty() {
                        to = vec!["done"];
                    }
                    for t in to {
                        let dest = if t == "done" { done.clone() } else { format!("{}/{}", h.id, t) };
                        out.push_str(&format!(
                            "  \"{}/{}\" -> \"{}\" [label=\"{}\"];\n",
                            h.id, n.id, dest, label
                        ));
                    }
                }
            }
        }
        out.push_str("}\n");
        out
    }
}
