import express from 'express'
import { JiraClient } from '../llm/jiraClient'
import { z } from 'zod'

export const jiraRouter = express.Router()

// Request validation schema
const FetchJiraRequestSchema = z.object({
  issueKey: z.string().min(1, 'Issue key is required')
})

interface JiraFetchRequest {
  issueKey: string
}

interface JiraFetchResponse {
  storyTitle: string
  description: string
  acceptanceCriteria: string
}

jiraRouter.post('/', async (req: express.Request, res: express.Response): Promise<void> => {
  try {
    // Validate request body
    const validationResult = FetchJiraRequestSchema.safeParse(req.body)

    if (!validationResult.success) {
      res.status(400).json({
        error: `Validation error: ${validationResult.error.message}`
      })
      return
    }

    const request: JiraFetchRequest = validationResult.data

    // Create Jira client and fetch issue
    try {
      const jiraClient = new JiraClient()
      const extractedData = await jiraClient.fetchIssue(request.issueKey)

      const response: JiraFetchResponse = {
        storyTitle: extractedData.storyTitle,
        description: extractedData.description,
        acceptanceCriteria: extractedData.acceptanceCriteria
      }

      res.json(response)
    } catch (jiraError) {
      console.error('Jira error:', jiraError)
      const errorMessage = jiraError instanceof Error ? jiraError.message : 'Failed to fetch from Jira'
      res.status(400).json({
        error: errorMessage
      })
      return
    }
  } catch (error) {
    console.error('Error in Jira fetch route:', error)
    res.status(500).json({
      error: 'Internal server error'
    })
  }
})
