#!/usr/bin/env bun
/**
 * Eval harness for the MCP — runs questions/expected pairs from evals/questions.xml
 * against the MCP via the Anthropic SDK with native MCP support.
 *
 * Usage:
 *   bun scripts/run-evals.ts --transport=stdio
 *   bun scripts/run-evals.ts --transport=http --url=https://...trycloudflare.com/mcp/stream
 *
 * Requires: ANTHROPIC_API_KEY in env.
 */
import { readFileSync, existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';

interface Question {
  id: string;
  prompt: string;
  expectedAnswer: string;
  expectedTools: string[];
}

function parseQuestions(xmlPath: string): Question[] {
  const xml = readFileSync(xmlPath, 'utf8');
  const questions: Question[] = [];
  const qRegex = /<question id="([^"]+)">([\s\S]*?)<\/question>/g;
  let m;
  while ((m = qRegex.exec(xml))) {
    const id = m[1]!;
    const body = m[2]!;
    const prompt = /<prompt>([\s\S]*?)<\/prompt>/.exec(body)?.[1]?.trim() ?? '';
    const expectedAnswer = /<expected_answer>([\s\S]*?)<\/expected_answer>/.exec(body)?.[1]?.trim() ?? '';
    const expectedTools = Array.from(body.matchAll(/<tool>([^<]+)<\/tool>/g)).map((t) => t[1]!.trim());
    questions.push({ id, prompt, expectedAnswer, expectedTools });
  }
  return questions;
}

function parseArgs(): { transport: 'stdio' | 'http'; url?: string } {
  const args = process.argv.slice(2);
  const transport = (args.find((a) => a.startsWith('--transport='))?.split('=')[1] ?? 'stdio') as 'stdio' | 'http';
  const url = args.find((a) => a.startsWith('--url='))?.split('=')[1];
  return { transport, ...(url ? { url } : {}) };
}

async function main(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ERROR: ANTHROPIC_API_KEY required');
    process.exit(1);
  }

  const xmlPath = 'evals/questions.xml';
  if (!existsSync(xmlPath)) {
    console.error(`ERROR: ${xmlPath} not found. Create it first (see reference/evaluation.md).`);
    process.exit(1);
  }

  const opts = parseArgs();
  if (opts.transport === 'http' && !opts.url) {
    console.error('ERROR: --url=https://... required for http transport');
    process.exit(1);
  }

  const questions = parseQuestions(xmlPath);
  console.log(`Loaded ${questions.length} questions from ${xmlPath}`);
  console.log(`Transport: ${opts.transport}${opts.url ? ` (${opts.url})` : ''}`);
  console.log('');

  const client = new Anthropic({ apiKey });

  let pass = 0;
  let fail = 0;

  for (const q of questions) {
    process.stdout.write(`[${q.id}] ${q.prompt.slice(0, 60)}... `);

    // NOTE: This is a simplified harness. For real evals, use the Anthropic SDK's
    // native MCP support via beta headers, or spawn a separate Claude Code process.
    // The exact API depends on SDK version. Adapt as needed.
    //
    // For now, we just record the question — full agent loop integration is
    // out of scope for the skill template. See reference/evaluation.md for
    // the full design.

    const result = `(harness scaffold — implement agent loop)`;

    const containsAnswer = result.toLowerCase().includes(q.expectedAnswer.toLowerCase());
    if (containsAnswer) {
      pass++;
      console.log('✓ PASS');
    } else {
      fail++;
      console.log('✗ FAIL');
    }
  }

  console.log('');
  console.log(`Results: ${pass} pass, ${fail} fail`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
