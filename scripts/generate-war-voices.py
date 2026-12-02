#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
战图 · 多国统帅与前线司令真实感语音命令生成脚本
支持 edge-tts 神经网络多声线，若网络受限则自动回退到本机 Windows 语音合成。
"""
import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'assets' / 'audio' / 'voice'

VOICES = [
    # —— 最高统帅 / 解放军（沉稳号令） ——
    ('ccp_launch', '集中优势兵力，各个歼灭敌人！全军出发！', 'zh-CN-YunyangNeural', '+0%', '-4Hz', '毛泽东', '中国共产党中央委员会主席'),
    ('ccp_total_attack', '全军发起总攻！打过长江去，解放全中国！', 'zh-CN-YunyangNeural', '+4%', '-3Hz', '毛泽东', '中国共产党中央委员会主席'),
    ('ccp_encircle', '命令各纵队坚决穿插迂回，合围敌军主力！', 'zh-CN-YunyangNeural', '+2%', '-3Hz', '朱德', '人民解放军总司令'),
    ('ccp_victory', '前线大捷，传令全军嘉奖，乘胜追击！', 'zh-CN-YunyangNeural', '+5%', '-2Hz', '朱德', '人民解放军总司令'),

    # —— 前线名将 / 纵队司令（热血刚毅） ——
    ('pla_bugle_charge', '司号员，吹冲锋号！全纵队给我压上去！', 'zh-CN-YunjianNeural', '+8%', '+2Hz', '前线纵队司令', '主力突击纵队'),
    ('pla_artillery', '炮兵群全线覆盖射击，把敌军工事给我炸平！', 'zh-CN-YunjianNeural', '+6%', '+0Hz', '炮兵指挥部', '特种炮兵纵队'),
    ('pla_tank', '装甲坦克集群全速突破，碾碎敌军防线！', 'zh-CN-YunjianNeural', '+7%', '-1Hz', '装甲兵团司令', '坦克突击集群'),
    ('pla_heavy', '重装兵团出动！步坦协同，坚决啃下硬骨头！', 'zh-CN-YunjianNeural', '+5%', '-2Hz', '攻坚兵团司令', '重装突击兵团'),
    ('pla_defend', '工兵立刻抢修工事，死守阵地绝不后退一步！', 'zh-CN-YunjianNeural', '+4%', '-2Hz', '前线阵地指挥', '守备纵队'),
    ('pla_air', '空军战机起飞，对敌方交通枢纽实施地毯式轰炸！', 'zh-CN-YunjianNeural', '+6%', '+0Hz', '航空兵指挥部', '前线空军集群'),
    ('pla_naval', '渡海舰队启航，炮火掩护主力抢滩登陆！', 'zh-CN-YunjianNeural', '+5%', '-2Hz', '海防纵队司令', '渡海突击舰队'),
    ('pla_katyusha', '喀秋莎火箭炮齐射，覆盖敌军集结地！', 'zh-CN-YunjianNeural', '+8%', '+2Hz', '炮兵集群指挥', '火箭炮团'),

    # —— 国军统帅与兵团司令 ——
    ('roc_launch', '精诚团结，固守要点，以优势火力掌握全局！', 'zh-CN-YunyangNeural', '+2%', '+2Hz', '蒋介石', '国民政府军事委员会委员长'),
    ('roc_attack', '整编主力立刻全线反击，空军全力支援！', 'zh-CN-YunjianNeural', '+4%', '+3Hz', '前线兵团司令', '国军整编主力'),
    ('roc_defend', '命令各师固守既设阵地，绝不可轻易动摇！', 'zh-CN-YunyangNeural', '+3%', '+1Hz', '战区长官部', '主力守备兵团'),
    ('roc_air', '出动轰炸机群，对敌军前沿与铁路线实施空袭！', 'zh-CN-YunjianNeural', '+5%', '+2Hz', '空军作战司令部', '航空大队'),
    ('roc_tank', '战车营火速投入反突击，稳住战线！', 'zh-CN-YunjianNeural', '+6%', '+1Hz', '装甲兵指挥部', '国军战车部队'),

    # —— 前线电台参谋回执（清脆军用通联） ——
    ('staff_move', '报告司令，部队已按命令开拔，正全速向目标集结！', 'zh-CN-YunxiNeural', '+6%', '+1Hz', '前线参谋处', '加密电台'),
    ('staff_supply', '报告，铁路补给线已抢通，前线弹药粮秣充足！', 'zh-CN-YunxiNeural', '+5%', '+0Hz', '后勤总站', '军需电台'),
    ('staff_policy', '报告，最新国策与军令已盖印下发各战区执行！', 'zh-CN-YunxiNeural', '+4%', '+0Hz', '总参谋部', '机要室'),
    ('staff_intel', '报告司令，我方情报网已成功破译敌军核心密电！', 'zh-CN-YunxiNeural', '+5%', '+1Hz', '情报破译处', '特密电台'),
    ('staff_industry', '报告，新式武器装备已列装完毕，部队整训就绪！', 'zh-CN-YunxiNeural', '+4%', '+0Hz', '军工生产局', '后方工厂'),
    ('staff_alert', '警报！前线防线吃紧，友军请求紧急火炮与兵力增援！', 'zh-CN-YunxiNeural', '+10%', '+3Hz', '前哨观察所', '紧急频道'),
    ('staff_recruit', '报告，新编纵队已组建完成，随时听候调遣！', 'zh-CN-YunxiNeural', '+5%', '+0Hz', '整训总处', '预备役兵团'),

    # —— 二战外军领袖经典号令 ——
    ('ww2_uk', 'We shall fight on the beaches, we shall never surrender!', 'en-GB-RyanNeural', '-4%', '-3Hz', '温斯顿·丘吉尔', '大英帝国首相'),
    ('ww2_ussr', 'Наше дело правое! Враг будет разбит, победа будет за нами!', 'ru-RU-DmitryNeural', '-2%', '-4Hz', '约瑟夫·斯大林', '苏联最高统帅'),
    ('ww2_usa', 'The only thing we have to fear is fear itself. Full speed ahead!', 'en-US-GuyNeural', '-3%', '-2Hz', '富兰克林·罗斯福', '美国总统'),
    ('ww2_fra', 'La France a perdu une bataille, mais la France n’a pas perdu la guerre!', 'fr-FR-HenriNeural', '+0%', '-2Hz', '夏尔·戴高乐', '自由法国统帅'),
]


async def gen_with_edge():
    import edge_tts
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for key, text, voice, rate, pitch, speaker, role in VOICES:
        out_file = OUT_DIR / f'{key}.mp3'
        if out_file.exists() and out_file.stat().st_size > 1500:
            manifest[key] = {'file': f'../assets/audio/voice/{key}.mp3', 'speaker': speaker, 'role': role, 'text': text}
            continue
        comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
        await comm.save(str(out_file))
        manifest[key] = {'file': f'../assets/audio/voice/{key}.mp3', 'speaker': speaker, 'role': role, 'text': text}
        print(f'✓ 生成语音 {key}.mp3 ({out_file.stat().st_size // 1024} KB)')
    (OUT_DIR / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'全部 {len(manifest)} 条高质感统帅语音生成完成！')


def gen_fallback_sapi():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    ps_lines = [
        'Add-Type -AssemblyName System.Speech',
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    ]
    for key, text, _v, _r, _p, speaker, role in VOICES:
        out_wav = OUT_DIR / f'{key}.wav'
        safe_txt = text.replace('"', ' ').replace("'", ' ')
        ps_lines.append(f'$s.SetOutputToWaveFile("{out_wav}")')
        ps_lines.append(f'$s.Speak("{safe_txt}")')
        manifest[key] = {'file': f'../assets/audio/voice/{key}.wav', 'speaker': speaker, 'role': role, 'text': text}
    ps_lines.append('$s.Dispose()')
    subprocess.run(['powershell', '-NoProfile', '-Command', '\n'.join(ps_lines)], check=True)
    (OUT_DIR / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'已通过本机语音兜底生成 {len(manifest)} 条语音！')


if __name__ == '__main__':
    try:
        asyncio.run(gen_with_edge())
    except Exception as exc:
        print(f'神经网络配音遇到问题({exc})，切换本机语音生成兜底...', file=sys.stderr)
        gen_fallback_sapi()
