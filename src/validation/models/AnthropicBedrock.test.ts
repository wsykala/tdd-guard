import { describe, test, expect, vi, beforeEach } from 'vitest'
import { AnthropicBedrock } from './AnthropicBedrock'
import AnthropicBedrockClient from '@anthropic-ai/bedrock-sdk'
import { Config } from '../../config/Config'
import { SYSTEM_PROMPT } from '../prompts/system-prompt'

vi.mock('@anthropic-ai/bedrock-sdk')

// Test constants
const DEFAULT_TEST_PROMPT = 'test prompt'

describe('AnthropicBedrock', () => {
  let sut: Awaited<ReturnType<typeof createSut>>
  let client: AnthropicBedrock

  beforeEach(() => {
    sut = createSut({
      awsRegion: 'us-east-1',
      awsAccessKey: 'test-access-key',
      awsSecretKey: 'test-secret-key',
      modelVersion: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
    })
    client = sut.client
  })

  test('should implement IModelClient interface', () => {
    expect(client.ask).toBeDefined()
  })

  test('should accept optional Config in constructor', () => {
    const config = new Config()
    const bedrockClient = new AnthropicBedrock(config)
    expect(bedrockClient).toBeDefined()
  })

  test('should create Bedrock client with AWS credentials from config', () => {
    expect(sut.wasCreatedWithRegion('us-east-1')).toBe(true)
  })

  test('uses model version from config', async () => {
    const call = await sut.askAndGetCall()
    expect(call.model).toBe('anthropic.claude-3-5-sonnet-20241022-v2:0')
  })

  test('includes system prompt in API call', async () => {
    const call = await sut.askAndGetCall()
    expect(call.system).toBe(SYSTEM_PROMPT)
  })

  test('sets max tokens to 1024', async () => {
    const call = await sut.askAndGetCall()
    expect(call.max_tokens).toBe(1024)
  })

  test('passes prompt as user message', async () => {
    const prompt = 'Does this follow TDD?'
    const call = await sut.askAndGetCall(prompt)
    expect(call.messages).toEqual([
      {
        role: 'user',
        content: prompt,
      },
    ])
  })

  test('ask method should return text from response', async () => {
    const expectedText = 'Model response text'
    const result = await sut.askWithResponse(expectedText)

    expect(result).toBe(expectedText)
  })

  test('ask method should throw error when API call fails', async () => {
    await expect(sut.askWithError('API error')).rejects.toThrow('API error')
  })

  test('ask method should handle empty content array', async () => {
    sut.mockCreate.mockResolvedValue({ content: [] })

    await expect(client.ask(DEFAULT_TEST_PROMPT)).rejects.toThrow()
  })

  test('ask method should handle missing text property', async () => {
    sut.mockCreate.mockResolvedValue({ content: [{ type: 'image' }] })

    await expect(client.ask(DEFAULT_TEST_PROMPT)).rejects.toThrow()
  })
})

// Test Helpers
interface MessageCreateParams {
  model: string
  system: string
  max_tokens: number
  messages: Array<{ role: string; content: string }>
}

interface SutOptions {
  awsRegion?: string
  awsAccessKey?: string
  awsSecretKey?: string
  awsSessionToken?: string
  modelVersion?: string
}

function createSut(options: SutOptions = {}) {
  vi.clearAllMocks()

  const mockCreate = vi.fn().mockResolvedValue({
    content: [{ text: 'Model response' }],
  })

  const mockBedrockConstructor = vi.mocked(AnthropicBedrockClient)
  mockBedrockConstructor.mockImplementation(
    () =>
      ({
        messages: {
          create: mockCreate,
        },
      }) as unknown as AnthropicBedrockClient
  )

  const config = new Config({
    awsRegion: options.awsRegion,
    awsAccessKey: options.awsAccessKey,
    awsSecretKey: options.awsSecretKey,
    awsSessionToken: options.awsSessionToken,
    modelVersion: options.modelVersion,
  })
  const client = new AnthropicBedrock(config)

  const mockResponse = (text: string): void => {
    mockCreate.mockResolvedValue({
      content: [{ text }],
    })
  }

  const getLastCall = (): MessageCreateParams => {
    const lastCall = mockCreate.mock.calls[mockCreate.mock.calls.length - 1]
    const params = lastCall[0]
    return {
      model: params.model,
      system: params.system,
      max_tokens: params.max_tokens,
      messages: params.messages,
    }
  }

  const askAndGetCall = async (
    prompt = DEFAULT_TEST_PROMPT
  ): Promise<MessageCreateParams> => {
    await client.ask(prompt)
    return getLastCall()
  }

  const wasCreatedWithRegion = (region: string): boolean => {
    return mockBedrockConstructor.mock.calls.some(
      (call) => call[0]?.awsRegion === region
    )
  }

  const askWithResponse = async (
    responseText: string
  ): Promise<string | undefined> => {
    mockResponse(responseText)
    return client.ask(DEFAULT_TEST_PROMPT)
  }

  const askWithError = async (
    errorMessage: string
  ): Promise<string | undefined> => {
    mockCreate.mockRejectedValue(new Error(errorMessage))
    return client.ask(DEFAULT_TEST_PROMPT)
  }

  return {
    client,
    mockCreate,
    mockBedrockConstructor,
    config,
    mockResponse,
    getLastCall,
    askAndGetCall,
    wasCreatedWithRegion,
    askWithResponse,
    askWithError,
  }
}
