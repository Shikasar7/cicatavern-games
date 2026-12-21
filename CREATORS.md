# 制卡者说明：一份整合包，两端游玩

**简体中文** · [English](CREATORS.en.md) · [玩家说明](README.md)

## 契约共鸣（0.2.10）

两端共用角色卡的 `data.extensions.cicatavern.game` 规则。完整战斗、开启养成且配置了可用魔宠时，`resonanceEnabled: true` 让这张卡初次加载就开启共鸣。省略开关或设为 false 默认关闭。单独打开开关不会生成魔宠或赋予新技能。

在 `resonances` 中使用同伴名或可收服敌人的名称为键，同名的 `forms` 必须有进化形态。每项需要 `name`、`effect` 和 `lesson`。效果可选 chase、armour、echo 或 dive，分别用于追击、护甲、回复和俯冲。俯冲还需要 `partner` 与对应的变量 `path`。练习题提供 prompt、choices 和从 0 开始的 answer。按技能名提供插画。以下片段可合入已有的 game 配置。

```json
{
  "level": "full", "growth": {"level":"rich","raise":true},
  "companions": {"狼": {}},
  "forms": {"狼":[{"name":"狼"},{"name":"白狼","at":{"level":2}}]},
  "resonanceEnabled": true,
  "resonances": {"狼":{"name":"长歌","effect":"echo","detail":"回合结束时为全队回复生命。",
    "lesson":[{"prompt":"狼在等你的信号。","choices":["回应长歌","走开"],"answer":0}]}}
}
```

## 导出 CicaTavern 整合包

在 CicaTavern 编辑游戏规则并导出原版 ZIP。根目录保留 `cicatavern-pack.json`（`format: cicatavern-card-pack`，`version: 1`）及其 `card` 指向的 `card.png` 或 `card.json`。新建时清单中的 rules、sim 会并入角色卡；剧本和世界书请嵌在卡里。补图不会修改已安装的角色卡。保持清单 `name` 与卡名相同，便于已有角色补图。可另发一张 PNG 或 JSON 供只玩文字的玩家使用。不要把扩展 JS、上传代码、密钥或本机路径塞进卡片。图片由玩家在扩展内选择导入。扩展本身不带任何特定角色的图包。

保留 `data.extensions.cicatavern` 对象，按需组合以下字段：

- `sim`：经营规则，level 为 on。
- `game`：游戏规则，完整战斗使用 full，不需要再配一家店。
- `plots`：剧本数组。`default_plot` 填其中一个剧本的 id 自动开局，否则手动启用。给每个剧本、场景、要点分配稳定、唯一的 id，更新时不要换号。程序沿用 CicaTavern 的场景、要点、出口及支线规则，取同轮的状态、战斗和检定结果。

推荐发扩展版 ST 卡时移除旧的「CicaTavern 游戏」运行脚本，不要删掉角色卡自己的状态栏或配套变量脚本。原版和 ST 版应分别命名，注明运行依赖和图包版本。群聊不启用。推荐先用没有额外脚本的卡做第一轮验证，再加状态栏和变量脚本。

## 最小试验卡

把下面对象另存为 UTF-8 JSON，在 ST 的角色管理中导入。第一轮先不要开变量脚本，空输入点打烊；核对天数、余额、上一条候选和刷新后的状态。示例用内置农场模板，不依赖第一张经营卡。

```json
{
  "spec": "chara_card_v2",
  "spec_version": "2.0",
  "data": {
    "name": "雨后小农场",
    "description": "你负责叙述一座小农场的日常，根据当日纪要写人物和场景，不复述账本。",
    "personality": "",
    "scenario": "",
    "first_mes": "雨刚停。{{user}}，今天从哪块田开始？",
    "alternate_greetings": [],
    "mes_example": "",
    "extensions": {
      "cicatavern": {
        "sim": {
          "level": "on",
          "archetype": "farm",
          "startFunds": 500
        }
      }
    }
  }
}
```

## 开场、记账和故事

- 经营规则取自 sim。不要把数值逻辑交给模型，也不要让其他脚本重复执行打烊。所有生成均由玩家自己的 ST 发起。普通对话可以携带盘面操作；同一回复后的多条玩家发言合为一轮。
- 可在内嵌世界书用 `[InitVar]` 条目提供初值，禁用条目也会读取。开场白中有效的 `<initvar>` YAML 对象按共享逻辑替换基础初值，因此各开场写全必需字段。通过 `bindings.money`、`bindings.day` 和 `bindings.bonds` 映射变量路径，注意 moneyScale 的换算。测试每个开场及来回切换。
- 模型回复可包含规则支持的少量标记，例如 `【经营|口碑|+2】`。请在叙事中自然体现，不向玩家重复展示纪要。改动历史楼层不会追溯改账。不同候选若正文相同，基于正文的校验不能区分仅来自第三方扩展的区别。
- 需要战斗时，另带 `data.extensions.cicatavern.game`，完整规则的 level 为 full。对手、技能、同伴名称与经营配置一致。故事可停在 `【战斗|山贼:普通】` 或 `【检定|灵巧|DC12】`，标记放在回复末尾。不要把战斗后的奖励提前写到同一回复。悬赏与切磋在满足卡片条件时从盘面发起；能否收服取决于规则、队伍和实际判定。
- 图片按清单名称匹配。头像用「头像·人物名」，事件用「事件·标题」，经营 CG 用「经营结局·结局名」或「经营满好感·人物名」，可有性别后缀。立绘按 roster 和 sprites 主文件关联。图包要有根目录 cicatavern-pack.json，format 为 cicatavern-card-pack、version 为 1；动态模式会按清单关联 expressions、sprites 的 live 层和 scenes。
- 给玩家写清可选依赖、是否应导入内嵌世界书、是否需要启用内嵌正则。若卡中另带脚本，请说明来源和用途；扩展不会替玩家启用这些脚本。

## 发卡前逐项试

- [ ] 备份测试聊天；从新聊天开局，每种开场都试一次，切换后不带走旧草稿。
- [ ] 打烊、重新生成、右划、返回旧候选、分支和删楼均核对天数与余额。
- [ ] 用空输入重试失败的请求，不能重复生成玩家发言或再扣一次款。
- [ ] 有 MVU 时分别检查玩家、回复两层的变量；不装时也能开局。
- [ ] 无图可玩，有图时检查肖像、商品、场景、图鉴；手机横竖屏手测，尤其是大包。
- [ ] 有战斗时测胜、负、收服、检定和再生成；确认状态栏不重复加奖励。
- [ ] 关掉扩展后聊天正文照常可读。确认发布文件没有测试聊天、个人设置和无权分发的素材。

## 单张 PNG 分发

游戏卡保留原始游戏、经营和剧本规则。data.extensions.cicatavern.asset_manifest_url 指向固定 HTTPS 清单，asset_bindings 版本为 1，使用卡包的 roster、sprites、scenes、images、foes、skills、cgs 等配图关系。规则和名称对应关系来自 PNG，远端只提供媒体字节。清单 version 使用 1 到 48 个英文字母、数字、下划线、点或短横线。files 放图片，videoFiles 可选，放 cgs 下的 MP4。每项 name 是原始包内相对路径（包括扩展名），url 是同源 HTTPS 绝对地址，format 为 png、jpg、webp 或 mp4，size 为字节数，sha256 为小写十六进制。视频应带同组静态备选。更新图片时保持名称不变，先传内容再更换清单。改角色关系、文件名、规则时需重发 PNG。

仅绑定这个地址的普通卡不会获得原生游戏功能。素材服务器要允许从 ST 网页跨域 GET，无需 Cookie 或上传权限。所有 URL 都会随卡或清单公开。不要写入密钥。请同时测试静图和全量、暂停续传以及离线重开。

迁移旧版 ZIP 时，asset_bindings.originals 按当前包内相对路径记录作者原图的 SHA-256，可用数组保存多版原图的摘要。previousNames 按当前路径列出同一用途的旧文件路径。改过文件名时应在打包阶段用角色、图名、表情或 CG 组别关联旧版条目，无法确认用途时不要填。摘要和别名放在 PNG，避免由可变服务器清单决定覆盖玩家改图。

## 分包、断点和镜像

0.2.9 起可选用清单的 `transfer` 对象。原 files、videoFiles、PNG 地址保持不变。transfer.version 为数字 1。bundles 数组中每项为同源 HTTPS 的 url、分包 sha256、按拼接顺序排列的文件 SHA-256 数组 members。每包 2 到 512 个不同文件，最多 12 MiB，用原媒体字节直接拼接，文件名为分包摘要加 .bin。图片与视频分别组包。只在整组都缺少时下载分包。下载完成后先验整包，再按每项 size 拆开并逐项验摘要及格式。分包异常退回单文件。

transfer.mirrors 是最多 3 个独立的 HTTPS 域名地址，例如 `["https://cdn.example.com"]`，不带结尾斜杠。备用站必须能提供同路径的公开文件，文件名使用小写摘要加扩展名。所有站点都要允许跨域 GET 和单段 Range，建议暴露 Content-Range 响应头。客户端先显示域名，经确认才向这些站点下载。线路按实际下载表现选择，不会把带查询参数的地址发到镜像。清单仍由原始地址获取。
