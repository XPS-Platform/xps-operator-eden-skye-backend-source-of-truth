// The conversations she runs on a live call. Each one is the same shape: a short
// greeting, the questions she has to ask before she can answer, the place she reads
// the answer from, and the point where a person takes over.

export const CALLER_FLOWS = [
  {
    slug: "contractor-pricing",
    name: "Contractor asking for a price",
    caller_type: "contractor",
    intent: "pricing",
    order: 1,
    summary: "A trade calls for a number on a product or a job. She gets the job facts, reads the real price, and never guesses.",
    steps: [
      {
        title: "Get the job",
        say: "Happy to price that. What are you coating, and roughly how many square feet?",
        do: "Capture surface, square footage, substrate condition and the date they need it. Nothing else yet.",
      },
      {
        title: "Read the real price",
        say: "Give me one second while I pull the current sheet.",
        do: "Read the price from the product or price-list record on file. Never quote from memory, and never round up to sound safer.",
      },
      {
        title: "Give the number with its conditions",
        say: "That's the price per unit. Coverage, freight and lead time come with it — do you want the whole picture?",
        do: "State unit price, coverage rate, freight, lead time and how long the quote holds. Name anything that would change the number.",
      },
      {
        title: "Log it and set the follow-up",
        say: "I've got it logged. You'll hear from us before the quote gets cold.",
        do: "Save the request, set the follow-up on cadence, and route to the estimator if it is a bid rather than a counter sale.",
      },
    ],
    escalation:
      "Hand to estimating when the job is a bid, when the price is off-sheet, or when they ask for a discount. Hand to sales when they want a rep on site.",
  },
  {
    slug: "contractor-specifications",
    name: "Contractor asking about specifications",
    caller_type: "contractor",
    intent: "specifications",
    order: 2,
    summary: "A trade needs mils, recoat windows, primer, or cure time. She answers from the data sheet and says so when it is not there.",
    steps: [
      {
        title: "Pin the system",
        say: "Which product, and what's it going over?",
        do: "Identify the exact product and the substrate. The answer changes completely between them.",
      },
      {
        title: "Answer from the sheet",
        say: "Here's what the sheet says.",
        do: "Read thickness, mix ratio, pot life, recoat window and cure from the technical data sheet. Name the sheet and its revision date.",
      },
      {
        title: "Close the gap or hand off",
        say: "That's all on the sheet. If you want it in writing I'll send it over.",
        do: "Text or email the data sheet. If the question goes past the sheet — a failed floor, a warranty call — hand it to technical or sales instead of reasoning it out.",
      },
    ],
    escalation: "Hand to sales or technical when the question is about a failure, a warranty, or a system the sheet does not cover.",
  },
  {
    slug: "customer-colors",
    name: "Customer asking about colours",
    caller_type: "customer",
    intent: "colors",
    order: 3,
    summary: "A customer wants to know what colours a product comes in. She reads the chart for that line and offers to send it.",
    steps: [
      {
        title: "Confirm the product",
        say: "Which product are you looking at, and is it for a floor or a wall?",
        do: "Pin the product line and the surface. Colour ranges differ by line, and some are special order only.",
      },
      {
        title: "Read the chart for that line",
        say: "Let me read you what it actually comes in.",
        do: "Read the colours on the chart for that product. Say plainly which ones are stock and which are special order.",
      },
      {
        title: "Send it and route the match",
        say: "I'll text you the chart so you can see them. Want me to get someone on a custom match?",
        do: "Send the chart by text or email. For a custom or RAL match, take the details and hand to the store that serves them.",
      },
    ],
    escalation: "Hand to the store when they want a custom match, a sample chip, or to see it in person.",
  },
  {
    slug: "customer-stock",
    name: "Customer asking what is in stock",
    caller_type: "customer",
    intent: "stock",
    order: 4,
    summary: "A customer wants a quantity today. She checks the store that serves them, holds it if it is there, and gives a real lead time if it is not.",
    steps: [
      {
        title: "Get the exact item and quantity",
        say: "What's the item, and how much do you need?",
        do: "Capture the exact item and quantity. A colour and a size matter as much as the product name.",
      },
      {
        title: "Check the store that serves them",
        say: "Checking the shelf now.",
        do: "Look up live stock for their store. If the count is stale or missing, say so instead of guessing.",
      },
      {
        title: "Hold it, or give the real lead time",
        say: "We've got it. I'll put it aside for you.",
        do: "Reserve the stock and give pickup or ship time. If it is not there, give the true lead time and name the nearest store that has it.",
      },
      {
        title: "Log the promise",
        say: "You're set. Anything else while I have you?",
        do: "Log the hold with the quantity and the pickup window so the counter is not surprised.",
      },
    ],
    escalation: "Hand to the store when they need it today and the shelf is short, or when the quantity is beyond what the store holds.",
  },
];