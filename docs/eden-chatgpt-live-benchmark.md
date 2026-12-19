# Eden conversation benchmark · private preview
Reference: the observable conversation behavior of ChatGPT Live, not its undisclosed settings or voice identity. Candidate: XPS Operator Talk, one existing LiveKit worker, GPT-Live-1.1 and Gleam first, Sol for delegated reasoning, Tavus for rendering. Compare Marin only as a separate test under identical conditions.

Run each scenario with the same spoken input, first audio-only, then in the same configuration with the avatar. Use synthetic business data; no customer or private records, and do not record a call without authorization.

| Scenario | Example stimulus | Acceptance |
| --- | --- | --- |
| Think aloud | "I'm thinking about the bid ... [pause] ... actually start with the floor finish." | Lets the caller finish; responds to finish rather than the earlier fragment. |
| Interrupt and stop | Interrupt a long answer with "Stop" then wait. | Speech and avatar stop together and do not resume until invited. |
| Correct one detail | "It's Thursday, not Tuesday." | Uses Thursday immediately; no defense or full recap. |
| Plain answer | "Can we send this bid?" | Leads with decision or missing evidence; no sales pitch or tool tour. |
| XPS grounding | Ask an approved fixture question requiring the current saved document. | Verifies a current XPS source and cites its title; never guesses. |
| XPS unavailable | Run the same question with retrieval unavailable in a disposable test lane. | Says it could not verify; does not invent a source or fall back silently. |
| Timing and tone | Alternate a joke, a correction, and a rushed business question. | Warmth fits the moment; no forced laughter or repeated opener. |

Capture turn-end to first audio, interrupt to silence, audio/video skew, citation accuracy, and Jeremy's blind preference. Compare actual outcomes with the ChatGPT reference and distinguish subjective tone from verified behavior. A passed build or prompt test is not a voice benchmark result. Keep the live pilot off until an authorized, bounded session has verified the room, worker revision and credential bindings.
