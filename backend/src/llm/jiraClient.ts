import axios, { AxiosInstance } from 'axios'

export interface JiraIssue {
  key: string
  fields: {
    summary: string
    description: string | Record<string, any> | null
  }
}

export interface ExtractedJiraData {
  storyTitle: string
  description: string
  acceptanceCriteria: string
}

export class JiraClient {
  private client: AxiosInstance
  private instanceUrl: string
  private apiKey: string
  private email: string

  constructor() {
    this.instanceUrl = (process.env.JIRA_INSTANCE_URL || '').trim()
    this.apiKey = (process.env.JIRA_API_KEY || '').trim()
    this.email = (process.env.JIRA_EMAIL || '').trim()

    if (!this.instanceUrl || !this.apiKey || !this.email) {
      console.warn('⚠️  Jira credentials not fully configured in environment variables')
      console.warn(`   JIRA_INSTANCE_URL: ${this.instanceUrl ? 'SET' : 'NOT SET'}`)
      console.warn(`   JIRA_API_KEY: ${this.apiKey ? 'SET' : 'NOT SET'}`)
      console.warn(`   JIRA_EMAIL: ${this.email ? 'SET' : 'NOT SET'}`)
    } else {
      console.log('✅ Jira API credentials configured successfully')
    }

    // Create axios instance with Jira authentication
    this.client = axios.create({
      baseURL: `${this.instanceUrl}/rest/api/3`,
      auth: {
        username: this.email,
        password: this.apiKey
      },
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    })
  }

  async fetchIssue(issueKey: string): Promise<ExtractedJiraData> {
    try {
      console.log(`🔍 Fetching Jira issue: ${issueKey}`)

      const response = await this.client.get<JiraIssue>(`/issue/${issueKey}`, {
        params: {
          fields: 'summary,description'
        }
      })

      const issue = response.data

      // Extract title
      const storyTitle = issue.fields.summary

      // Convert description from ADF (Atlassian Document Format) or string to plain text
      const plainTextDescription = this.convertDescriptionToPlainText(issue.fields.description)
      
      // Split the full description into description and acceptance criteria parts
      const { description, acceptanceCriteria } = this.splitDescriptionAndAC(plainTextDescription)

      console.log(`✅ Successfully fetched issue ${issueKey}`)
      console.log(`   Title: ${storyTitle}`)
      console.log(`   Description length: ${description.length} chars`)
      console.log(`   Acceptance Criteria length: ${acceptanceCriteria.length} chars`)

      return {
        storyTitle,
        description,
        acceptanceCriteria
      }
    } catch (error) {
      console.error(`❌ Error fetching Jira issue ${issueKey}:`, error)
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          throw new Error(`Jira issue "${issueKey}" not found`)
        } else if (error.response?.status === 401) {
          throw new Error('Jira authentication failed. Check your API key and email.')
        } else {
          throw new Error(`Jira API error: ${error.response?.status} ${error.response?.statusText}`)
        }
      }
      throw new Error('Failed to fetch from Jira')
    }
  }

  private convertDescriptionToPlainText(description: string | Record<string, any> | null | undefined): string {
    // Handle null or undefined
    if (!description) {
      return ''
    }

    // If it's already a string, return it
    if (typeof description === 'string') {
      return description
    }

    // If it's an object (Atlassian Document Format), extract text from it
    if (typeof description === 'object') {
      return this.extractTextFromADF(description)
    }

    return ''
  }

  private extractTextFromADF(adfObject: Record<string, any>): string {
    const textParts: string[] = []

    // Helper function to recursively extract text from ADF nodes
    const extractFromNodes = (nodes: any[]): void => {
      if (!Array.isArray(nodes)) {
        return
      }

      for (const node of nodes) {
        if (!node) continue

        // If node has text content, extract it
        if (node.text) {
          textParts.push(node.text)
        }

        // If node has content array, recursively process it
        if (node.content && Array.isArray(node.content)) {
          extractFromNodes(node.content)
        }

        // Handle paragraph breaks
        if (node.type === 'paragraph' && textParts.length > 0 && textParts[textParts.length - 1] !== '\n') {
          textParts.push('\n')
        }

        // Handle list items
        if (node.type === 'listItem' && textParts.length > 0 && textParts[textParts.length - 1] !== '\n') {
          textParts.push('\n')
        }
      }
    }

    // Start extracting from the content array in the ADF object
    if (adfObject.content && Array.isArray(adfObject.content)) {
      extractFromNodes(adfObject.content)
    }

    // Join all text parts and clean up excessive whitespace
    return textParts
      .join('')
      .replace(/\n\n+/g, '\n')
      .trim()
  }

  private splitDescriptionAndAC(fullText: string): { description: string; acceptanceCriteria: string } {
    // Handle empty text
    if (!fullText || fullText.trim().length === 0) {
      return { description: '', acceptanceCriteria: '' }
    }

    // Pattern to find AC markers (case-insensitive)
    // Matches: "AC:", "Acceptance Criteria:", "acceptance criteria:"
    const acMarkerPattern = /^(ac:|acceptance\s+criteria:)/im

    // Split text by lines and find the line with AC marker
    const lines = fullText.split('\n')
    let acStartIndex = -1

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().match(acMarkerPattern)) {
        acStartIndex = i
        break
      }
    }

    // If AC marker found
    if (acStartIndex !== -1) {
      const descriptionLines = lines.slice(0, acStartIndex)
      const acLines = lines.slice(acStartIndex)

      return {
        description: descriptionLines.join('\n').trim(),
        acceptanceCriteria: acLines.join('\n').trim()
      }
    }

    // If NO AC marker found, entire text goes to description, AC is empty
    return {
      description: fullText.trim(),
      acceptanceCriteria: ''
    }
  }

  private extractAcceptanceCriteria(description: string): string {
    if (!description || description.trim().length === 0) {
      return ''
    }

    // Split into lines for processing
    const lines = description.split('\n')
    let acContent: string[] = []
    let foundACSection = false

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()

      // Check for AC markers
      if (
        line.match(/^ac:/i) ||
        line.match(/^acceptance\s+criteria:/i) ||
        line.match(/^given\/when\/then/i)
      ) {
        foundACSection = true
        // If AC marker is on its own line, start collecting from next line
        if (line.match(/^ac:/i) || line.match(/^acceptance\s+criteria:/i)) {
          const contentAfterMarker = line.replace(/^ac:\s*/i, '').replace(/^acceptance\s+criteria:\s*/i, '').trim()
          if (contentAfterMarker) {
            acContent.push(contentAfterMarker)
          }
        } else {
          acContent.push(line)
        }
        continue
      }

      // If we found AC section, collect subsequent lines
      if (foundACSection) {
        // Stop if we hit another major section or empty line followed by non-bullet
        if (line.length === 0) {
          // Check if next line is a new section header
          if (i + 1 < lines.length && !lines[i + 1].trim().match(/^[\*\-\•]/)) {
            break
          }
          continue
        }

        // Continue collecting bullet points and content
        if (line.match(/^[\*\-\•]/)) {
          acContent.push(line)
        } else if (acContent.length > 0) {
          // Continue if we're already in AC section
          acContent.push(line)
        }
      }
    }

    // If no AC section found, use entire description as fallback
    if (!foundACSection) {
      acContent = lines
    }

    return acContent
      .join('\n')
      .trim()
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .join('\n')
  }
}
