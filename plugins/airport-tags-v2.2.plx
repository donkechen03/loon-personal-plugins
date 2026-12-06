#!name=机场多用途标签解析器 V2.2（TG快捷管理联动）
#!desc=延续V2.1多用途与nodeRules，读取长按节点操作保存的TG标签记录，更新订阅后同步节点名
#!author=ChatGPT
#!tag=机场,标签,Telegram
#!type=parser
#!loon_version=3.5.1(983)
#!date=2026-12-02

[Argument]
airport = input,"Kitty",tag=机场名称,desc=如 Kitty、小屋、猫熊
roles = input,"主力",tag=用途标签,desc=如 主力,优质
extra = input,"",tag=全机场附加标签,desc=留空或 TG
nodeRules = input,"",tag=指定节点标签,desc=格式 TG@香港01;优质@美国02

[Script]
generic script-path=https://raw.githubusercontent.com/donkechen03/loon-personal-plugins/main/scripts/airport-tags-v22.js,tag=机场多用途标签,timeout=20,argument=[{airport},{roles},{extra},{nodeRules}]
