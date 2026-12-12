export const canvasBlocks = {
  segments: {
    suggestion: ["customer", "segmented"],
    number: "01",
    title: "Customer segments",
    zone: "Customer",
    definition: "The distinct groups of people or organizations the enterprise intends to reach and serve.",
    question: "Who matters most, and which groups have needs, behaviors, channels, or economics that justify treating them differently?",
    orgLens: "Mass segments often support a Programmed Machine; diversified segments may justify a Divisional Form; interdependent segments create platform hybrids.",
    warning: "A segment is not simply a demographic category. It matters when it requires a distinct offer, relationship, channel, or economic logic."
  },
  relationships: {
    suggestion: ["value", "identity_community"],
    number: "03",
    title: "Customer relationships",
    zone: "Customer",
    definition: "The types of relationships established with customer segments, from personal assistance to automated or co-created relationships.",
    question: "What kind of relationship does each segment expect, and how much human judgment, community, or automation does it require?",
    orgLens: "Dedicated relationships can support Personal or Professional logic; automated relationships favor Programmed systems; co-creation invites community and project elements.",
    warning: "A promised relationship that the operating model cannot sustain becomes a hidden cost and a source of customer distrust."
  },
  channels: {
    suggestion: ["boundary", "mixed"],
    number: "04",
    title: "Channels",
    zone: "Customer",
    definition: "The communication, distribution, and sales channels through which value is proposed and delivered.",
    question: "How do customers want to be reached, and which mix of owned, partner, direct, and indirect channels creates a coherent experience?",
    orgLens: "Owned standardized channels support Programmed coordination; partner channels loosen boundaries; direct advisory channels can strengthen Personal or Professional patterns.",
    warning: "Channel convenience can obscure who actually owns the customer relationship and which organization learns from customer insight."
  },
  value: {
    suggestion: ["value", "novelty"],
    number: "02",
    title: "Value propositions",
    zone: "Offer",
    definition: "The bundle of products and services that creates value for a specific customer segment.",
    question: "Which customer problem are we solving—and why would this offer be chosen over an alternative?",
    orgLens: "Novel or customized value often pulls work toward Project Pioneers; stable professional judgment can point toward a Professional Assembly.",
    warning: "A value proposition that sounds distinctive may still rely on an operating model the organization cannot support."
  },
  resources: {
    suggestion: ["value", "expertise"],
    number: "06",
    title: "Key resources",
    zone: "Infrastructure",
    definition: "The most important physical, intellectual, human, or financial assets required to make the model work.",
    question: "Which resources are essential to the promise, and which can be acquired, shared, or reached through partners?",
    orgLens: "Capital-intensive infrastructure tends toward Programmed logic; scarce human expertise favors Professional or Project forms; brand and customer data can shift power toward relationship units.",
    warning: "Owning a resource is not automatically strategic. The important question is whether it creates an advantage the model depends on."
  },
  activities: {
    suggestion: ["value", "price_reliability"],
    number: "07",
    title: "Key activities",
    zone: "Infrastructure",
    definition: "The most important actions the organization must perform for the business model to work.",
    question: "Does value depend mainly on production, problem solving, or managing a platform and network?",
    orgLens: "Production favors standardization and scale; problem solving favors professional or project coordination; platform activity favors a hybrid core plus network governance.",
    warning: "A model can promise innovation while rewarding only repeatable activity. The metrics will eventually reveal the real priority."
  },
  partners: {
    suggestion: ["boundary", "networked"],
    number: "08",
    title: "Key partners",
    zone: "Infrastructure",
    definition: "The network of suppliers and partners whose resources or activities make the model work.",
    question: "Which activities and resources should remain internal, and which partnerships improve scale, risk, capability, or access?",
    orgLens: "Heavy partnering loosens organizational boundaries and can favor project networks or open models; tightly integrated models retain clearer command structures.",
    warning: "Outsourcing an activity also outsources part of the organization’s learning. The boundary decision is therefore a design decision."
  },
  cost: {
    suggestion: ["value", "price_reliability"],
    number: "09",
    title: "Cost structure",
    zone: "Financial viability",
    definition: "The most important costs created by resources, activities, partnerships, channels, and relationships.",
    question: "Is the model primarily cost-driven or value-driven, and where do fixed costs, scale, and scope shape strategic choices?",
    orgLens: "Cost-driven models often reward machine-like efficiency; value-driven models require stronger professional or project discretion and may accept slack.",
    warning: "Cost cutting can improve a local metric while destroying the capability the value proposition depends on."
  },
  revenue: {
    suggestion: ["economics", "recurring"],
    number: "05",
    title: "Revenue streams",
    zone: "Financial viability",
    definition: "The ways the organization captures value from each customer segment through transaction or recurring revenues.",
    question: "What is each segment truly willing to pay for, and which pricing mechanism fits both the value and the behavior we want?",
    orgLens: "Recurring and outcome-based revenue require longer service ownership; cross-subsidy models require explicit platform or community governance; one-time transactions can reinforce personal or portfolio logic.",
    warning: "Revenue design is also behavior design. People will optimize for whatever the payment mechanism makes visible and valuable."
  }
};
