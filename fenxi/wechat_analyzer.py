# -*- coding: utf-8 -*-
"""
微信聊天记录分析工具
统计双方聊天记录条数并生成扇形统计图
"""

import re
import os
import sys
from collections import Counter
from datetime import datetime

try:
    import matplotlib.pyplot as plt
    import matplotlib
    matplotlib.rcParams['font.sans-serif'] = ['SimHei', 'Microsoft YaHei', 'Arial Unicode MS']
    matplotlib.rcParams['axes.unicode_minus'] = False
except ImportError:
    print("正在安装 matplotlib...")
    os.system(f"{sys.executable} -m pip install matplotlib -q")
    import matplotlib.pyplot as plt
    import matplotlib
    matplotlib.rcParams['font.sans-serif'] = ['SimHei', 'Microsoft YaHei', 'Arial Unicode MS']
    matplotlib.rcParams['axes.unicode_minus'] = False


def parse_wechat_record(file_path):
    """
    解析微信聊天记录文件
    支持常见的微信聊天记录格式
    """
    # 常见的时间格式模式
    time_patterns = [
        r'\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}',  # 2023-01-01 10:00:00
        r'\d{4}/\d{2}/\d{2}\s+\d{2}:\d{2}:\d{2}',  # 2023/01/01 10:00:00
        r'\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}',      # 2023-01-01 10:00
        r'\d{2}:\d{2}:\d{2}',                       # 10:00:00
        r'\d{2}:\d{2}',                              # 10:00
        r'\d{4}年\d{2}月\d{2}日\s+\d{2}:\d{2}',   # 2023年01月01日 10:00
    ]
    
    # 组合成完整的聊天记录匹配模式
    patterns = []
    for tp in time_patterns:
        # 时间 + 空格/换行 + 用户名 + 冒号 + 内容
        patterns.append(re.compile(rf'{tp}\s+([^:\n]+):\s*(.+)', re.UNICODE))
        # 时间 + 换行 + 用户名 + 换行 + 内容 (手机导出格式)
        patterns.append(re.compile(rf'{tp}\n+([^\n]+)\n+(.+)', re.UNICODE | re.DOTALL))
    
    # 简单格式: 用户名 + 冒号 + 内容
    patterns.append(re.compile(r'^([^:\n]+):\s*(.+)', re.UNICODE))
    
    sender_counts = Counter()
    messages = []
    
    with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    
    lines = content.split('\n')
    
    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # 尝试所有模式
        matched = False
        for pattern in patterns:
            match = pattern.match(line)
            if match:
                sender = match.group(1).strip()
                msg_content = match.group(2).strip()
                
                # 过滤掉系统消息
                if sender in ['系统消息', '微信团队', '文件传输助手']:
                    continue
                if len(sender) > 20:  # 过滤掉过长的匹配（可能是错误匹配）
                    continue
                    
                sender_counts[sender] += 1
                messages.append((sender, msg_content))
                matched = True
                break
    
    return sender_counts, messages


def detect_senders(file_path):
    """
    自动检测聊天双方
    """
    # 尝试多种编码
    encodings = ['utf-8', 'gbk', 'gb2312', 'utf-16', 'ansi']
    
    for encoding in encodings:
        try:
            with open(file_path, 'r', encoding=encoding, errors='ignore') as f:
                content = f.read()
            break
        except:
            continue
    
    # 提取可能的发送者
    patterns = [
        r'\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s+([^:\n]{1,20}):',
        r'\d{4}/\d{2}/\d{2}\s+\d{2}:\d{2}:\d{2}\s+([^:\n]{1,20}):',
        r'^([^:\n]{1,20}):',
    ]
    
    senders = []
    for pattern in patterns:
        matches = re.findall(pattern, content, re.MULTILINE)
        senders.extend([m.strip() for m in matches if len(m.strip()) > 0 and len(m.strip()) < 20])
    
    # 统计出现频率最高的发送者
    counter = Counter(senders)
    top_senders = [s for s, _ in counter.most_common(10)]
    
    return top_senders


def generate_pie_chart(sender_counts, output_path='chat_stats.png'):
    """
    生成扇形统计图
    """
    if len(sender_counts) == 0:
        print("没有检测到聊天记录!")
        return False
    
    # 获取前两名（通常是聊天的双方）
    top_senders = sender_counts.most_common(10)
    
    # 如果发送者太多，合并为"其他"
    if len(top_senders) > 5:
        main_senders = top_senders[:4]
        others_count = sum([count for _, count in top_senders[4:]])
        main_senders.append(('其他', others_count))
    else:
        main_senders = top_senders
    
    names = [name for name, _ in main_senders]
    counts = [count for _, count in main_senders]
    total = sum(counts)
    
    # 设置颜色
    colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8']
    
    # 创建图形
    fig, ax = plt.subplots(figsize=(10, 8))
    
    # 生成百分比标签
    def make_autopct(values):
        def my_autopct(pct):
            count = int(round(pct * total / 100.0))
            return f'{pct:.1f}%\n({count}条)'
        return my_autopct
    
    # 绘制饼图
    wedges, texts, autotexts = ax.pie(
        counts, 
        labels=names, 
        autopct=make_autopct(counts),
        colors=colors[:len(names)],
        startangle=90,
        explode=[0.05] * len(names),  # 稍微分离各个扇形
        shadow=True,
        textprops={'fontsize': 12}
    )
    
    # 美化标签
    for text in texts:
        text.set_fontsize(13)
        text.set_fontweight('bold')
    
    for autotext in autotexts:
        autotext.set_color('white')
        autotext.set_fontsize(11)
        autotext.set_fontweight('bold')
    
    # 添加标题
    ax.set_title(f'微信聊天记录统计\n总计: {total} 条消息', fontsize=16, fontweight='bold', pad=20)
    
    # 添加图例
    legend_labels = [f'{name}: {count}条' for name, count in main_senders]
    ax.legend(wedges, legend_labels, title="发送者", loc="center left", bbox_to_anchor=(1, 0, 0.5, 1))
    
    plt.tight_layout()
    plt.savefig(output_path, dpi=150, bbox_inches='tight', facecolor='white')
    print(f"\n[OK] 统计图已保存: {os.path.abspath(output_path)}")
    
    plt.show()
    return True


def print_stats(sender_counts, messages):
    """
    打印统计信息
    """
    print("\n" + "="*50)
    print("微信聊天记录统计结果")
    print("="*50)
    
    total = sum(sender_counts.values())
    print(f"\n总计消息数: {total} 条\n")
    
    print("发送者统计:")
    print("-" * 40)
    
    for sender, count in sender_counts.most_common():
        percentage = (count / total * 100) if total > 0 else 0
        bar = "█" * int(percentage / 2)
        print(f"{sender:15} | {count:4}条 ({percentage:5.1f}%) {bar}")
    
    print("-" * 40)


def main():
    print("="*50)
    print("微信聊天记录分析工具")
    print("="*50)
    print("\n请确保你的聊天记录文件格式如下:")
    print("  2023-01-01 10:00:00 用户A: 消息内容")
    print("  2023-01-01 10:01:00 用户B: 消息内容")
    print("\n或其他常见微信导出格式")
    print("-"*50)
    
    # 获取文件路径
    if len(sys.argv) > 1:
        file_path = sys.argv[1]
    else:
        file_path = input("\n请输入聊天记录文件路径: ").strip()
    
    # 去除可能的引号
    file_path = file_path.strip('"\'')
    
    if not os.path.exists(file_path):
        print(f"❌ 错误: 文件不存在 - {file_path}")
        
        # 显示当前目录下的txt文件
        current_dir = os.getcwd()
        txt_files = [f for f in os.listdir(current_dir) if f.endswith('.txt')]
        if txt_files:
            print(f"\n当前目录下的文本文件:")
            for f in txt_files:
                print(f"  - {f}")
        return
    
    print(f"\n[文件] 正在分析: {file_path}")
    print("[处理] 解析中...")
    
    # 解析聊天记录
    sender_counts, messages = parse_wechat_record(file_path)
    
    if len(sender_counts) == 0:
        print("\n[警告] 未解析到聊天记录!")
        print("\n可能的原因:")
        print("1. 文件格式不是标准的微信聊天记录格式")
        print("2. 文件编码问题")
        print("\n尝试检测发送者...")
        
        senders = detect_senders(file_path)
        if senders:
            print(f"\n检测到的可能发送者: {', '.join(senders[:5])}")
        
        print("\n请确保文件格式为以下之一:")
        print("  - 时间 用户名: 消息内容")
        print("  - 用户名: 消息内容")
        return
    
    # 打印统计
    print_stats(sender_counts, messages)
    
    # 生成统计图
    print("\n[图表] 正在生成扇形统计图...")
    output_path = os.path.splitext(file_path)[0] + '_stats.png'
    generate_pie_chart(sender_counts, output_path)
    
    print("\n[完成] 分析完成!")


if __name__ == '__main__':
    main()
