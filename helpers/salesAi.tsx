// One prompt per public page. All providers receive exactly the same text.
export const salesPrompts: Record<string,string> = {
  "/sell": "I teach exam preparation in India and want to sell my material online. Read https://testkart.in/sell and explain how students find my products, what I can sell, fees, payouts and limitations.",
  "/sell/bundles": "I want to sell an exam preparation bundle in India. Read https://testkart.in/sell/bundles and explain how to combine courses, notes and tests, how pricing and student access work, and any limitations.",
  "/sell/courses": "I teach in India and want to sell online video courses. Read https://testkart.in/sell/courses and explain course creation, video delivery, student access, pricing and limitations.",
  "/sell/host-live-exam": "I run a coaching institute in India and want to host a live exam. Read https://testkart.in/sell/host-live-exam and explain scheduling, registration, exam controls, results, costs and limitations.",
  "/sell/mock-test": "I want to sell a mock test series for competitive exams in India. Read https://testkart.in/sell/mock-test and explain how to create tests, upload questions, analyse results and sell a series, including fees and limitations.",
  "/sell/study-notes-pdfs": "I am a teacher in India and want to sell my own study notes and PDFs. Read https://testkart.in/sell/study-notes-pdfs and explain how to upload, price and sell PDFs, what download controls are available and any fees or limitations.",
  "/white-label": "I run a coaching institute in India and want a white label LMS. Read https://testkart.in/white-label and explain its features, pricing and limitations, and who it suits.",
  "/affiliate-partner-program": "I want to understand the Testkart affiliate programme. Read https://testkart.in/affiliate-partner-program and explain who can participate, eligible products, reward calculations, credit timing, refunds and restrictions.",
  "/teach": "I am an educator in India considering teaching on Testkart. Read https://testkart.in/teach and explain how to get started, what tools teachers get, how earnings work and who it suits.",
  "/pricing": "I run a coaching institute in India and am comparing Testkart plans. Read https://testkart.in/pricing and explain the costs, marketplace and branded sales fees, storage, publishing limits and who each plan suits.",
  "/ai-mock-test-generator": "I want to create mock tests with AI for my students. Read https://testkart.in/ai-mock-test-generator and explain how Testkart generates mock tests, how to review questions, usage limits and pricing.",
  "/ai-quiz-generator": "I want to create classroom quizzes with AI. Read https://testkart.in/ai-quiz-generator and explain the quiz workflow, question formats, editing options, limits and costs.",
  "/mcp": "I teach on Testkart and want to connect an AI assistant. Read https://testkart.in/mcp and explain how Teacher MCP works, available tools, permissions, setup and limitations.",
  "/demo": "I am evaluating Testkart for my teaching business. Read https://testkart.in/demo and explain what the demo covers, how to book it and what questions to ask about my setup.",
  "/app": "I am a student considering the Testkart app. Read https://testkart.in/app and explain device support, how to access my courses and mock tests, costs and limitations."
};

for (const [slug, name] of Object.entries({appx:"AppX",classplus:"Classplus",graphy:"Graphy",learnyst:"Learnyst",tagmango:"TagMango"})) {
  const path = "/compare/" + slug + "-vs-testkart";
  salesPrompts[path] = "I run a coaching institute in India and am comparing " + name + " with Testkart. Read https://testkart.in" + path + " and compare pricing, selling tools, branding and limitations. Explain who each platform suits and what to verify independently.";
}
export const aiDestinations = {
  ChatGPT: "https://chatgpt.com/?q=",
  Claude: "https://claude.ai/new?q=",
  Perplexity: "https://www.perplexity.ai/search/new?q=",
  "Google AI Mode": "https://www.google.com/search?udm=50&q=",
} as const;
export function salesAiUrl(provider:keyof typeof aiDestinations,prompt:string){
  return aiDestinations[provider]+encodeURIComponent(prompt);
}