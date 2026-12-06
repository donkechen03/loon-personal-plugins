#!name=机场标签解析器
#!desc=为节点名称添加机场前缀，保留原始节点参数；建议先在小屋订阅测试
#!author=ChatGPT
#!tag=节点,订阅,重命名
#!type=parser
#!loon_version=3.5.0(969)
#!date=2026-11-21

[Argument]
prefix = input,"小屋",tag=机场名称,desc=例如小屋、虎云、淘气兔、猫熊、69云、俄罗斯（不需要输入方括号）

[Script]
generic script-path=https://raw.githubusercontent.com/donkechen03/loon-personal-plugins/main/scripts/airport-label-parser.js,tag=节点机场前缀,timeout=20,argument=[{prefix}]
