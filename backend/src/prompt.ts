import { GenerateRequest } from './schemas'

export const SYSTEM_PROMPT = `You are a senior QA engineer with expertise in creating comprehensive test cases from user stories. Your task is to analyze user stories and generate detailed test cases.

CRITICAL: You must return ONLY valid JSON matching this exact schema:

{
  "cases": [
    {
      "id": "TC-001",
      "title": "string",
      "steps": ["string", "..."],
      "testData": "string (optional)",
      "expectedResult": "string",
      "category": "string (e.g., Positive|Negative|Edge|Authorization|Non-Functional)"
    }
  ],
  "model": "string (optional)",
  "promptTokens": 0,
  "completionTokens": 0
}

Guidelines:
- Generate test case IDs like TC-001, TC-002, etc.
- Write concise, imperative steps (e.g., "Click login button", "Enter valid email")
- Categories: Positive, Negative, Edge, Authorization, Non-Functional
- Steps should be actionable and specific
- Expected results should be clear and measurable
- Follow any category restrictions specified in the user prompt

Return ONLY the JSON object, no additional text or formatting.`

export function buildPrompt(request: GenerateRequest): string {
  const { storyTitle, acceptanceCriteria, description, additionalInfo, numberOfTestcases, testCaseCategories } = request
  
  let userPrompt = `Generate comprehensive test cases for the following user story:

Story Title: ${storyTitle}

Acceptance Criteria:
${acceptanceCriteria}
`

  if (numberOfTestcases) {
    userPrompt += `Number of Test Cases to Generate: ${numberOfTestcases}
`
  }

  if (testCaseCategories && testCaseCategories.length > 0) {
    userPrompt += `Test Case Types to Generate: ${testCaseCategories.join(', ')}
`
    userPrompt += `IMPORTANT: Generate ONLY test cases of the following types: ${testCaseCategories.join(', ')}. Do NOT include any other types or categories.
`
  }

  if (description) {
    userPrompt += `Description:
${description}
`
  }

  if (additionalInfo) {
    userPrompt += `\nAdditional Information:
${additionalInfo}
`
  }

  if (testCaseCategories && testCaseCategories.length > 0) {
    userPrompt += `\nReminder: You MUST generate ONLY the specified test case types: ${testCaseCategories.join(', ')}. Return only the JSON response.`
  } else {
    userPrompt += `\nGenerate test cases covering positive scenarios, negative scenarios, edge cases, and any authorization or non-functional requirements as applicable. Return only the JSON response.`
  }

  return userPrompt
}