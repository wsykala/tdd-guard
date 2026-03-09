import AnthropicBedrockClient from '@anthropic-ai/bedrock-sdk'
import { Config } from '../../config/Config'
import { IModelClient } from '../../contracts/types/ModelClient'
import { SYSTEM_PROMPT } from '../prompts/system-prompt'

export class AnthropicBedrock implements IModelClient {
  private readonly config: Config
  private readonly client: AnthropicBedrockClient

  constructor(config?: Config) {
    this.config = config ?? new Config()
    const { awsRegion, awsAccessKey, awsSecretKey, awsSessionToken } =
      this.config
    if (awsAccessKey && awsSecretKey) {
      this.client = new AnthropicBedrockClient({
        awsRegion,
        awsAccessKey,
        awsSecretKey,
        awsSessionToken,
      })
    } else {
      this.client = new AnthropicBedrockClient({ awsRegion })
    }
  }

  async ask(prompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.config.modelVersion,
      system: SYSTEM_PROMPT,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    })

    return extractTextFromResponse(response)
  }
}

interface MessageResponse {
  content: Array<{ text?: string; type?: string }>
}


function extractTextFromResponse(response: MessageResponse): string {
  if (response.content.length === 0) {
    throw new Error('No content in response')
  }

  const firstContent = response.content[0]
  if (!('text' in firstContent) || !firstContent.text) {
    throw new Error('Response content does not contain text')
  }

  return firstContent.text
}
