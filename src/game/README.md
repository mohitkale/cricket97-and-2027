# src/game

Orchestration. Owns a sim instance, turns player input into sim commands, and exposes state and predicted events to presentation. Save and resume, replay log. May import `sim` only.

New Cricket 2027 matches store a bowling seed at the toss and keep the chosen surface across both innings. Standard resolves to hard. The default match feed draws a fresh plan from the seed, innings and delivery attempt. Recomputing a shot or resuming the same saved position preserves the plan. Practice, lessons and older saves without a seed retain their previous feeds.
