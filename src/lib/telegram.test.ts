// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from 'vitest';
import {getTelegramWebApp,initTelegram,isTelegram,openTelegramExternalLink,openTelegramShareLink,setTelegramBackButton,setTelegramClosingConfirmation,telegramLanguage} from './telegram';

afterEach(()=>{delete window.Telegram;vi.restoreAllMocks();});

describe('Telegram WebApp wrapper',()=>{
  it('does nothing safely outside Telegram',()=>{
    expect(isTelegram()).toBe(false);
    expect(getTelegramWebApp()).toBeUndefined();
    expect(()=>{initTelegram();setTelegramClosingConfirmation(true);setTelegramClosingConfirmation(false);setTelegramBackButton(true,()=>{});openTelegramExternalLink('https://example.com');openTelegramShareLink('https://t.me/share/url');}).not.toThrow();
    expect(telegramLanguage()).toBe('ru');
  });
  it('initializes supported SDK methods and disables swipes on version 7.7+',()=>{
    const calls:string[]=[];
    window.Telegram={WebApp:{initData:'query_id=test',ready:()=>calls.push('ready'),expand:()=>calls.push('expand'),setHeaderColor:c=>calls.push(`header:${c}`),setBackgroundColor:c=>calls.push(`background:${c}`),isVersionAtLeast:v=>v==='7.7',disableVerticalSwipes:()=>calls.push('swipes')}};
    expect(isTelegram()).toBe(true);initTelegram();
    expect(calls).toEqual(['ready','expand','header:#0D1220','background:#0D1220','swipes']);
  });
  it('reads only the Telegram language preference',()=>{
    window.Telegram={WebApp:{initDataUnsafe:{user:{language_code:'uz'}}}};
    expect(telegramLanguage()).toBe('uz');
  });
  it('wraps optional close, back, and link methods safely',()=>{
    const calls:string[]=[];const back=vi.fn();
    window.Telegram={WebApp:{platform:'android',enableClosingConfirmation:()=>calls.push('enable'),disableClosingConfirmation:()=>calls.push('disable'),openLink:url=>calls.push(`open:${url}`),openTelegramLink:url=>calls.push(`share:${url}`),BackButton:{show:()=>calls.push('show'),hide:()=>calls.push('hide'),onClick:cb=>{if(cb===back)calls.push('bind')},offClick:()=>calls.push('unbind')}}};
    setTelegramClosingConfirmation(true);setTelegramClosingConfirmation(false);setTelegramBackButton(true,back);setTelegramBackButton(false,back);
    expect(openTelegramExternalLink('https://example.com')).toBe(true);expect(openTelegramShareLink('https://t.me/share/url')).toBe(true);
    expect(calls).toEqual(['enable','disable','bind','show','unbind','hide','open:https://example.com','share:https://t.me/share/url']);
  });
  it('swallows SDK exceptions',()=>{
    window.Telegram={WebApp:{initData:'query_id=test',ready:()=>{throw new Error('SDK')}}};
    expect(()=>initTelegram()).not.toThrow();
  });
  it('treats the SDK loaded in a regular browser as outside Telegram',()=>{
    const calls:string[]=[];
    window.Telegram={WebApp:{initData:'',platform:'unknown',ready:()=>calls.push('ready'),openLink:url=>calls.push(`open:${url}`)}};
    expect(isTelegram()).toBe(false);initTelegram();
    expect(openTelegramExternalLink('https://example.com')).toBe(false);
    expect(calls).toEqual([]);
  });
});
