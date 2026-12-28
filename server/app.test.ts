import {describe,it,expect,vi,afterEach} from 'vitest';
import request from 'supertest';
import {PDFDocument} from 'pdf-lib';
import {APIError} from 'openai';
import {readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {app,aiConfiguration,classifyOpenAIError} from './app.js';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/2ioAAAAASUVORK5CYII=','base64');
afterEach(()=>vi.unstubAllEnvs());
describe('AI provider configuration',()=>{
  it('prefers Netlify AI Gateway credentials when available',()=>{
    expect(aiConfiguration({NETLIFY_AI_GATEWAY_KEY:'gateway-key',NETLIFY_AI_GATEWAY_URL:'https://gateway.test',OPENAI_API_KEY:'direct-key'} as NodeJS.ProcessEnv)).toEqual({apiKey:'gateway-key',baseURL:'https://gateway.test'});
  });
  it('uses a direct OpenAI key for local development',()=>{
    expect(aiConfiguration({OPENAI_API_KEY:'local-key'} as NodeJS.ProcessEnv)).toEqual({apiKey:'local-key'});
  });
  it('uses the standard Netlify OpenAI key and gateway URL pair',()=>{
    expect(aiConfiguration({OPENAI_API_KEY:'gateway-key',OPENAI_BASE_URL:'https://gateway.test'} as NodeJS.ProcessEnv)).toEqual({apiKey:'gateway-key',baseURL:'https://gateway.test'});
  });
  it('reports missing configuration if neither provider is configured',()=>{
    expect(aiConfiguration({} as NodeJS.ProcessEnv)).toBeNull();
  });
});
describe('Render deployment',()=>{
  it('allows the Telegram SDK, photo previews and Telegram Web embedding',async()=>{
    const r=await request(app).get('/api/health');const csp=r.headers['content-security-policy'];
    expect(csp).toMatch(/script-src 'self' https:\/\/telegram\.org/);expect(csp).toMatch(/img-src[^;]*blob:/);
    expect(csp).toMatch(/frame-ancestors[^;]*https:\/\/web\.telegram\.org/);expect(r.headers['x-frame-options']).toBeUndefined();
  });
  it('switches to a fallback Gemini model when the configured one is overloaded',async()=>{
    vi.stubEnv('NETLIFY_AI_GATEWAY_KEY','');vi.stubEnv('OPENAI_API_KEY','k');vi.stubEnv('OPENAI_MODEL','busy-model');
    vi.stubEnv('OPENAI_BASE_URL','https://generativelanguage.googleapis.com/v1beta/openai/');
    const result={documentType:'Квитанция',sender:'',amount:'',deadline:'',explanation:'ok',actions:[],readable:true};
    const fetchMock=vi.spyOn(globalThis,'fetch').mockImplementation(async url=>String(url).includes('busy-model')?new Response('overloaded',{status:503}):new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify(result)}]}}]})));
    try{
      const r=await request(app).post('/api/analyze?lang=ru').attach('document',png,{filename:'receipt.png',contentType:'image/png'});
      expect(r.status).toBe(200);expect(r.body.documentType).toBe('Квитанция');
      expect(fetchMock.mock.calls.map(c=>String(c[0]).match(/models\/([^:]+)/)?.[1])).toEqual(['busy-model','gemini-3.5-flash-lite']);
    }finally{fetchMock.mockRestore()}
  });
});
describe('document upload lifecycle',()=>{
  it('distinguishes OpenAI rate limits from exhausted API credits',()=>{
    const rate=new APIError(429,{code:'rate_limit_exceeded'},'rate limit',new Headers());
    const quota=new APIError(429,{code:'insufficient_quota'},'quota',new Headers());
    expect(classifyOpenAIError(rate)).toBe('RATE_LIMIT');
    expect(classifyOpenAIError(quota)).toBe('API_CREDITS');
  });
  it('accepts an image through memory storage and rejects it clearly when no secret is configured',async()=>{
    vi.stubEnv('OPENAI_API_KEY','');
    const before=readdirSync(tmpdir()).sort();
    const r=await request(app).post('/api/analyze?lang=ru').attach('document',png,{filename:'receipt.png',contentType:'image/png'});
    expect(r.status).toBe(503);expect(r.body.error).toMatch(/OPENAI_API_KEY/);
    const existing=new Set(before);
    expect(readdirSync(tmpdir()).filter(name=>!existing.has(name))).toEqual([]);
  });
  it('rejects a file with a misleading MIME type',async()=>{
    const r=await request(app).post('/api/analyze').attach('document',Buffer.from('not a png'),{filename:'x.png',contentType:'image/png'});
    expect(r.status).toBe(415);
  });
  it('rejects PDFs above the page limit without storing them',async()=>{
    const pdf=await PDFDocument.create();pdf.addPage();pdf.addPage();pdf.addPage();
    const r=await request(app).post('/api/analyze?lang=uz').attach('document',Buffer.from(await pdf.save()),{filename:'letter.pdf',contentType:'application/pdf'});
    expect(r.status).toBe(413);expect(r.body.error).toContain('2');
  });
  it('rejects unsupported types before AI processing',async()=>{
    const r=await request(app).post('/api/analyze').attach('document',Buffer.from('plain'),{filename:'note.txt',contentType:'text/plain'});
    expect([400,415]).toContain(r.status);
  });
  it('returns a localized message when the IP request limit is reached',async()=>{
    const ip='203.0.113.42';
    for(let i=0;i<10;i++) await request(app).post('/api/analyze?lang=uz').set('x-forwarded-for',ip);
    const r=await request(app).post('/api/analyze?lang=uz').set('x-forwarded-for',ip);
    expect(r.status).toBe(429);expect(r.body.error).toContain('So‘rovlar ko‘p');
  });
});
