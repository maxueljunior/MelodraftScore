// "What do you want to do?" (item L48) in Chinese: as askData.es.ts, downloaded only by who uses the app in Chinese, with a
// small model of its own (../models/ask-small-zh.bin).
import type { AskOther } from './askCatalog';
import { cutter } from './askCut';

/** id@what it does (or, for what the app does not do, why)@phrases */
const SAYS = `
fingering-text@在音符旁边写上弹这个音的手指编号。@指法;手指编号;指法数字;手指;哪个手指;用哪个手指弹;标指法;手指位置;右手手指;左手手指;大拇指;食指;中指;无名指;小指;音符上的数字;1 2 3 4 5
sticking-text@标明打击乐的每个音用哪只手打：右（R）或左（L）。@鼓法;哪只手打;鼓棒的左右手;左右手顺序;打鼓的手法;鼓棒
nashville-number-text@用级数的数字写和弦（纳什维尔记法）。@纳什维尔数字;数字和弦;用数字写和弦;级数的数字
roman-numeral-text@用罗马数字写和声分析。@罗马数字;和声分析;和弦的级数;级数分析;罗马数字分析
figured-bass@写数字低音的数字。@数字低音;通奏低音;低音的数字
chord-text@在谱表上方写和弦的名称（C、Am、G7）。@和弦符号;和弦;和弦名称;和弦标记;音符上方的和弦;吉他和弦;写和弦;和弦进行;加和弦
add-fretboard-diagram@放上吉他指板图，标出和弦的按法。@和弦图;品格图;指板图;吉他指板;和弦指法图;和弦按法;吉他和弦图;学习用的指法图;和弦的图
realize-chord-symbols@把写好的和弦变成谱表上的音符。@具像化和弦符号;和弦变成音符;转换和弦;把和弦写成音符;和弦生成伴奏
lyrics@在音符下面逐个音节写歌词。@唱词;歌词;歌曲的歌词;音符下面的歌词;音节;要唱的词;填词;写歌词;输入歌词;给歌加上文字;音符下面的文字;歌词文字
copy-lyrics-to-clipboard@复制全部歌词，可以粘贴到别处。@复制歌词;拷贝歌词;提取歌词
title-text@在页面上方写作品的名称。@标题;歌名;曲名;乐谱名称;作品名称;加标题
subtitle-text@在标题下面写较小的第二行。@副标题;标题的第二行;小标题
composer-text@写明是谁作的曲。@作曲;作曲者;作曲家;谁作的曲;作者名字;编曲者
poet-text@写明是谁作的词。@词作者;作词;作词者;谁写的词
staff-text@在一件乐器的谱表旁写任意文字。@谱表文本;自由文字;写文字;在乐谱上写评论;注释;备注;给乐手的说明
system-text@写对所有乐器都有效的文字。@总谱文本;给所有乐器的文字
expression-text@写音乐的性格：dolce、con anima、legato。@表情文本;表情;表情术语;dolce;音乐的性格
rehearsalmark-text@放上字母或数字，标出排练用的段落。@排练号;排练记号;排练字母;标记歌曲的段落;A 段和 B 段;副歌;段落标记
add-dynamic@说明音要响还是轻：p、mf、f、sfz。也在 符号面板 > 力度记号 里。@力度记号;力度;强弱;强和弱;响一点;轻一点;弹轻;弹响;音符的音量;强弱记号;突强
instrument-change-text@在谱表中途更换乐器。@改换乐器;中途换乐器;乐手换乐器;同一行谱换乐器
part-text@在页面上方写分谱的名称。@分谱名称;上方写乐器名
tempo@写音乐的速度：Allegro，或四分音符等于 120。@速度记号;速度;音乐的速度;bpm;快一点;慢一点;加快音乐;快板;四分音符等于 120;乐曲速度;速度标记;每分钟 120 拍;每分钟多少拍
add-slur@把不同的音连起来，一口气或一弓演奏。@圆滑线;连线;连音线;连接音符;音符上的弧线;连奏;乐句;连接两个音;legato;不断开地演奏;连着演奏;一口气唱完;不换气
add-hairpin@放上越来越响的记号。@渐强;慢慢变响;越来越响;音量逐渐增大;张开的渐强线;从弱到强;渐强记号
add-hairpin-reverse@放上越来越轻的记号。@渐弱;慢慢变轻;越来越轻;音量逐渐减小;收拢的渐弱线;从强到弱;渐弱记号
add-8va@表示这一段比写的高一个八度。@高八度记号;8va;高八度;高八度演奏
add-8vb@表示这一段比写的低一个八度。@低八度记号;8vb;低八度;低八度演奏
add-noteline@用一条直线连接两个音符。@音符锚线;两个音之间的线;从一个音到另一个音的直线
note-input@开始写谱：每个字母键或每次点击都会变成音符。@音符输入;写音符;输入音符;放音符;加音符;开始写谱;输入模式;铅笔
triplet@在两个音的时间里放三个音。@三连音;两拍里放三个音;一拍三个音;带 3 的八分音符;三个一组;带3的括号;三的括号
append-measures@在最后添加您想要的任意数量的小节。@添加小节;增加小节;更多小节;加长乐谱;更多空间;最后加小节;再加一个小节;在末尾插入小节;把副歌加长;歌曲加长
split-measure@在所选音符处把一个小节分成两个。@拆分小节;切开小节;分开小节;把小节分成两个
join-measures@把所选的小节合成一个。@合并小节;连接小节;把小节合起来
del-empty-measures@去掉末尾剩下的空小节。@删除空小节;去掉空小节;多余的空小节;删除末尾小节
time-delete@连同小节一起删掉这一段，并把前后接上。@删除小节;去掉小节;删掉小节;移除小节;移除所选区域;减少小节;合上空缺;把空的地方合上;扔掉一个小节
transpose@把整首或一段换到另一个调。@移调;转调;换调;改调;升调;降调;另一个调;高半音;高一个全音;从 C 大调到 D 大调;变调;小提琴的谱子给单簧管;低两个音;高一个音;吹另一种乐器
explode@把和弦分开，每件乐器一个音。@分解谱表;分解和弦给各乐器;分开和弦的声部;把和弦分给乐器;分开女高音和女低音;每个声部一行谱;把和弦拆开;拆成几行
implode@把几行谱表合成一行。@合并谱表;把几行谱合成一行;合并各行;缩编;紧凑的总谱;合成一行
reset-groupings@按拍号重新整理八分音符的分组。@重组节奏;整理八分音符;八分音符分组;修正分组
edit-style@改变乐谱的外观：文字、间距、小节号。@样式;乐谱外观;谱表间距;谱行间距
page-settings@改变纸张大小、页边距和谱表大小。@页面设置;页面大小;纸张大小;A4;页边距;横向;放大音符;音符大一点;谱表大一点;纸张
measures-per-system@决定每行放几个小节。@每行小节;每行小节数;每行四个小节;每行的小节数量
insert-textframe@在谱表之间放一块文字。@插入文本框;文本框;文字块;段落文字;练习说明
file-new@从空白或模板开始一份乐谱。@新建;新乐谱;从头开始;空白乐谱;创建乐谱;模板;怎么开始;从哪里开始;你的第一份乐谱;我的第一份乐谱;第一步
file-open@打开保存在您设备上的乐谱。@打开;打开文件;打开乐谱;打开 musicxml;打开 midi
file-save@把乐谱保存到同一个文件：在您的设备上；如果乐谱已在 Google Drive 或 OneDrive 中，就保存到那里。@保存;存盘;存档;保存文件;保存乐谱;不丢失工作
file-save-as@用另一个名字或在另一个文件夹保存。如果乐谱在 Google Drive 或 OneDrive 中，会询问保存位置。@另存为;换个名字保存;改文件名;重命名文件
file-save-to-cloud@把乐谱保存到您自己的 Google Drive 或 OneDrive，放在名为 Melodraft 的文件夹中。之后每次点击“保存”都写入同一个文件。@保存到云端;云端;云盘;谷歌云盘;Google Drive;OneDrive;保存到谷歌云盘;保存到 OneDrive;存到网上;在线备份;同步
file-save-a-copy@保存一份副本，原件保持不变。@保存副本;复制乐谱文件;文件的副本
file-export@生成 PDF、图片、MP3、MIDI、MusicXML 或视频。@导出;存为 pdf;生成 pdf;做成 pdf;mp3;音频文件;下载乐谱;乐谱图片;png;导出 midi;musicxml;乐谱视频;转成图片
file-convert-to-score@读取照片、PDF、录音或视频里的声音并写出乐谱。可以选择 PDF 的页面和录音里的乐器。个别音可能出错。@转换文件;乐谱照片;照片转乐谱;pdf 转乐谱;音频转乐谱;扫描乐谱;扫描;录音扒谱;扒谱;从纸到电脑;识别乐谱;让 PDF 可以编辑;变成可以编辑的;转换很长的 PDF;页数很多的 PDF;选择 PDF 的页面;选择录音里的乐器;音频里有哪些乐器;mp3 转乐谱;转换视频;视频转乐谱;mp4 转乐谱;视频扒谱;我有视频想要谱子;打开 mp4;打开视频;webm;m4a 转乐谱;转换 m4a;打开 m4a;aac 转乐谱;语音备忘录转乐谱;手机录音转乐谱
print@打印乐谱。@打印;打印机;印到纸上;印出来
parts@显示或生成每件乐器的谱子。@分谱;各声部分谱;每件乐器的谱子;按乐器分开;每个乐手的谱子;乐队分谱;给每个人一页;给我一页，给钢琴一页
project-properties@保存作品的信息：标题、作者、版权。@项目属性;版权;著作权;作品信息
action://notation/undo@撤回最后一次修改。@撤销;撤回;退回一步;我弄错了;ctrl z;取消刚才的操作;恢复成原来的样子
action://notation/redo@重新执行您撤销的操作。@恢复;重做;ctrl y;恢复撤销的内容
action://notation/cut@取出这一段，留着粘贴。@剪切;移动一段;剪切并粘贴
action://notation/copy@复制所选的一段。@拷贝;复制;复制一段;复制小节;在别处重复一段
action://notation/paste@粘贴您复制的内容。@粘贴;粘贴一段;贴上复制的内容
action://notation/delete@删除所选的内容。@删除;删掉;去掉;删除音符;去掉音符;擦除;清除;多余的音;不要的音
notation-select-all@选中整份乐谱。@全选;选择全部;整份乐谱
find@直接转到某个小节、页面或排练号。@查找;转到;跳转;转到小节;转到页面;找小节;第 10 小节在哪;跳到第 10 小节
preference-dialog@改变应用的工作方式：语言、颜色、快捷键。@偏好设置;设置;选项;配置
fullscreen@使用设备的整个屏幕。@全屏;整个屏幕
toggle-mixer@调节每件乐器的音量和音色。@混音器;调音台;每件乐器的音量;调低乐器;静音;让乐器静音;调高乐器音量;调高吉他音量;调低钢琴音量;换音色;关掉一件乐器
toggle-piano-keyboard@打开钢琴键盘，用来弹奏和写音符。@钢琴键盘;钢琴键;屏幕上的钢琴;显示钢琴;打开钢琴
toggle-instruments@显示乐器：添加、隐藏、改变顺序。@版面;添加乐器;别的乐器;删除乐器;再加一行谱;加长笛;加小提琴;乐器顺序;只要人声和钢琴;没有鼓的版本;去掉鼓;加大号;加一个声部的谱
toggle-palettes@打开符号面板：谱号、调号、小节线、记号。@符号面板;符号;音乐符号;符号在哪里;记号
inspector@显示并修改所选内容的细节。@属性;音符的细节;检查器
toggle-braille-panel@用盲文显示乐谱。@盲文;盲人乐谱;视障
toggle-undo-history-panel@列出您做过的一切，可以回到任何一步。@历史;历史记录;看看我做过什么;退回好几步
toggle-selection-filter@决定选择时包含什么：只要音符，或只要歌词。@选区筛选器;只选音符;选择过滤
manage-plugins@启用并打开应用的插件。@插件;管理插件;扩展;附加功能
online-handbook@打开网上的手册。@在线手册;手册;使用说明书;说明文档;向导;教程;入门;学习使用;使用方法;教我怎么用
p-clave@更换谱号：高音、低音、中音。@谱号;高音谱号;低音谱号;中音谱号;换谱号;C 谱号;次中音谱号
p-armadura@在谱表开头放升号或降号。@调号;改调号;开头的升号;开头的降号;调性记号;只标一次升号;开头固定的降号;三个升号
p-formula@改变拍号：4/4、3/4、6/8。@拍号;拍子;改拍号;三拍子;3 4;6 8;四三拍;圆舞曲拍子;四四拍
p-repeticao@放反复记号、D.C.、coda 和一、二房。@反复;重复一段;反复记号;反复小节线;一房二房;第一遍和第二遍;coda;尾声;da capo;从头反复;segno;跳跃;带两个点的线
p-barra@更换小节线：双线、终止线、反复线。@小节线;双小节线;双线;终止线;结尾的粗线
p-artic@放断奏、重音、保持音、强音和弓法。前四个也在音符栏里。@运音法;断奏;跳音;音符上的点;重音;保持音;强音;短跳音;上弓;下弓;弓法;奏法记号;音符上面的记号;短促的音;音要短促
b-sustenido@把音升高半音。@升号;加升号;给音符加升号
b-bemol@把音降低半音。@降号;加降号;给音符加降号
b-pausa@写一个休止符。@休止符;休止;四分休止符;八分休止符;放休止符
b-ponto@把音延长一半的时值。@附点;附点音符;附点四分音符;音符旁边的点
b-prolongar@把两个相同的音合成一个更长的音。@延音线;连接相同的音;延长音符;让音延续到下一小节;同音连线;音不重复弹;音连下去
b-tocar@播放乐谱。@播放;听乐谱;试听;听一听;放出来;播放音乐;弹给我听;放给我听
b-metronomo@播放时打开每拍的咔嗒声。@节拍器;拍子的咔嗒声;打拍子;标出节拍
x-junto@两个人不能同时在同一份乐谱上工作。@和朋友在网上一起写;一起编辑;协作;多人编辑;两个人同时;和朋友实时编辑
x-enviar@Melodraft 不发送消息。请导出文件，再用您自己的应用发送。@用微信发送;微信;用 whatsapp 发送;发邮件;发给别人;分享;分享链接;发布
x-compor@Melodraft 不作曲。它写下、播放并打印您创作的音乐。@给我写一首歌;帮我作曲;自动生成音乐;编一段旋律;自动编曲;自动作曲
x-gravar@Melodraft 不用麦克风录音。音符用鼠标、手指或键盘输入；您已有的录音可以转换，例如手机里的录音。@录我的声音;录音;录下我的演奏;录制音频;麦克风;话筒
x-vst@浏览器不能打开 VST 乐器和外部音色库。@vst;vsti;soundfont;安装音色;音色库;音源;kontakt;sf2
x-link@没有粘贴视频链接的地方。视频如果在您的设备上，可以直接转换；在电脑的 Chrome 或 Edge 里，您可以录制标签页的声音。@youtube 链接;youtube;粘贴视频链接;b站链接;spotify
x-conta@编辑器没有账号，也没有密码，打开就能用。只有在 Vitrine 发布的人才需要创建账号。@创建账号;登录;进入我的账号;密码;注册;忘记密码
menu-file-open@显示您最近打开的乐谱。@打开最近文件;最近的乐谱;上次的乐谱;最近文件
file-close@关闭打开的乐谱。@关闭;关闭乐谱;关闭文件;关闭标签页
file-save-selection@只把所选的一段保存到新文件。@保存选区;只保存一段;保存乐谱的一部分;只存一部分
quit@关闭一切，回到主页。@退出;退出程序;全部关闭;结束
a-nuvem-abrir@打开您 Google Drive 或 OneDrive 中的乐谱，包括在另一台设备上保存的乐谱。主页“最近”旁边也有同样的标签。@从谷歌云盘打开;从 Google Drive 打开;从 OneDrive 打开;打开云端的乐谱;从另一台电脑;另一台电脑;在另一台设备上继续
a-nuvem-como@说明 Melodraft 在您的账户中能看到什么、文件在哪里、什么时候保存，还有关闭按钮。“保存”旁边的箭头里也能找到。@关闭谷歌云盘;关闭 Google Drive;关闭 OneDrive;断开 Google Drive;断开我的谷歌账户;取消授权;我的文件在哪里;乐谱保存在哪里;隐私
g-colar@粘贴时让音符时值减半或加倍。@以一半时值粘贴;以两倍时值粘贴;粘贴得更快;粘贴得更慢
notation-swap@把所选的一段和复制的内容互换，换出来的会保留。@与剪贴板内容交换;和复制的内容交换;交换两段
g-selecionar@一次选中所有相似的内容，或整个段落。@选择相似内容;选择相同的;选择段落;选中所有一样的;选更多;批量选择
masterpalette@打开所有音乐符号的列表。@符号总面板;所有符号;符号列表;少见的符号
toggle-navigator@把页面缩小显示，方便在乐谱里移动。@导航视图;页面缩略图;小页面;总览
toggle-timeline@用表格显示整个作品：小节、调和速度。@时间轴;时间线;小节表格;作品地图;看曲式;看结构
toggle-percussion-panel@打开打击乐按钮，点击就能写。@鼓谱;打击乐面板;打击乐;鼓;架子鼓;鼓的按钮;写鼓谱
playback-setup@选择乐器的位置和播放用的声音。@播放设置;设置声音;声音配置;播放的声音
g-barras-tela@显示或隐藏各种栏：播放、音符和状态。@工具栏;显示工具栏;隐藏工具栏;音符栏;状态栏;播放按钮
menu-workspaces@记住屏幕的布置：面板和各种栏。@工作区;保存屏幕布局;屏幕布置
g-exibir@显示或隐藏不会印出来的东西：不可见元素、框体、页边距。@显示不可见元素;显示格式;显示框体;显示页边距;显示不规则小节;灰色标记
dock-restore-default-layout@把面板放回最初的位置。@恢复默认版面;恢复屏幕布局;整理面板;找回面板
b-visao@按页显示乐谱，或横向、纵向连续显示。@多页视图;连续视图;连续显示;分页显示;显示方式
b-zoom@在屏幕上放大或缩小乐谱，不改变纸张。在手写中，“锁定缩放”让手指只移动乐谱。@缩放;放大显示;缩小显示;拉近;拉远;屏幕上看整页;页宽;放大;缩小
b-concerto@按实际发声或按记谱显示移调乐器。@标准音高;实际音高;按实际音高显示;C 调总谱;移调乐器
g-notas@用字母键写音符：C 是 do，D 是 re，E 是 mi。@音符 do;音符 re;音符 mi;音符 fa;音符 sol;音符 la;音符 si;音名字母
g-acorde@在已有的音符上再放一个音，组成和弦。@添加到和弦;组成和弦;同时发声的音;两个音同时;写一个和弦;叠加音符;一个音叠在另一个上面
g-intervalos@按您选的距离，在上方或下方再加一个音。@音程;加音程;三度;五度;六度;八度;三度的第二声部;上方三度;四度;八度重叠;三度和声
g-quialteras@在一拍里放别的数量的音：2、4、5、6、7 等。@连音;二连音;四连音;五连音;六连音;七连音;其他连音;不规则的音组
g-inserir-compassos@在所选位置之前、之后或音乐开头加新小节。@插入小节;在前面插入小节;在后面插入小节;开头加小节;中间加小节;在中间插入小节;少一个小节;中间缺小节
g-quadros@在页面上留出空白处：上面、下面、旁边或末尾。@框体;垂直框;水平框;空白处;末尾的框;两首曲子之间的空间;标题框
g-espaco@让所选位置的音符更宽或更紧。@间距;拉伸;小节宽度;拉开音符;收紧音符;音符间距更大;间距更小;音符太挤;加宽小节
g-redefinir@恢复默认：位置、文字、符杠或整份乐谱。@重置;重置形状和位置;恢复默认;重置整份乐谱;撤掉手动调整;重置位置;把移动过的放回去
g-arquivo-estilo@把乐谱的外观存成文件，用到另一份乐谱上。@保存样式;加载样式;复制外观;另一份乐谱的样式
g-trocar-vozes@把两个声部互换。@交换声部;交换声部 1 和 2;交换声部 1 和 3;对调声部;从声部 1 换到 2
g-slash@用斜线代替音符，表示即兴伴奏或标出节奏。@用斜线填充;斜线;斜线记谱;节奏斜线
g-enarmonia@用另一个名字写同一个音：升 sol 或降 la。@等音;同音异名;升号改成降号;同一个音换名字;降号改成升号;用升号写;用降号写
resequence-rehearsal-marks@重新排列排练号的顺序：A、B、C。@排练记号重排序;整理排练字母;排练号重新编号
b-desenhar@用笔、手指或鼠标在五线谱上画音符、休止符、升降号和连线，Melodraft 会把它们写成乐谱。画一条小节线结束小节，它就是您写的长度；橡皮擦可以擦除。两根手指移动乐谱，栏中的“锁定缩放”让手指只移动。点一个写好的音符，就能对它使用按钮和符号面板。如果手指只移动乐谱，请在栏的选项中打开“用手指书写”。此功能仍在测试，可能会认错个别音符。@手写音符;画连线;画升号;画休止符;手写;手写输入;用笔写;用笔画音符;画音符;触控笔;手写笔;Apple Pencil;S Pen;手写识别;徒手画;手写变乐谱;画小节线;手写小节;擦掉手写的;笔的橡皮擦;按小节;按小节转换;手写拍号;橡皮擦;橡皮;用笔擦除;锁定缩放;解锁缩放;不缩放只移动;左右移动不缩放;总是自己缩放;两指移动乐谱;把手放在屏幕上;手写栏放在上方;左撇子;可以画什么
b-duracao@选择音符的时值：全音符、二分、四分、八分和更短的。@音符时值;全音符;二分音符;四分音符;八分音符;十六分音符;三十二分音符;六十四分音符;音符类型;16分音符;8分音符;4分音符;2分音符
b-bequadro@取消音符的升号或降号。@还原号;加还原号;本位音;取消升号;取消降号;去掉升号
b-dobrados@把音升高或降低一个全音。@重升号;重降号;两个升号;两个降号
b-vozes@在同一行谱上写不同的节奏：声部 1 到 4。@声部;声部 1;声部 2;声部 3;声部 4;第二声部;一行谱上两个声部;多声部
b-inverter@把符干、圆滑线或记号翻到另一边。@翻转方向;改变方向;翻转符干;符干向上;符干向下;翻转连线;符干方向反了
b-modos@选择输入音符的方式：按音名、按时值、只写节奏、只改音高或实时。@输入方式;按时值输入;按音名输入;只写节奏;只改音高;实时输入
b-loop@不停地播放同一段。@循环播放;循环;loop;重复播放;反复听一段;循环标记
b-rebobinar@把播放位置带回开头。@倒回;回到播放开头;从开头播放;回到最前面
b-velocidade@放慢或加快播放，不改变写下的速度。@播放速度;慢速播放;快速播放;慢一点听;放慢播放
b-contagem@音乐开始前先给一小节的咔嗒声。@预备拍;倒数;开始前数拍;演奏前数拍;空拍预备
b-midi@写下您在连接电脑的键盘上弹的音。@MIDI键盘;MIDI输入;连接键盘;接键盘;连接电钢琴;接电子琴
b-ajustes-tocar@决定播放什么：反复、和弦和编辑时的声音。@播放选项;播放反复;播放和弦记号;编辑时的声音;输入时听到声音
k-mover@把所选音符上移或下移：每次半音，按住 Ctrl 则是八度。@升高音符;降低音符;移动音符;上移八度;下移八度;改变音高
k-dobrar@把所选音符的时值减半或加倍。@时值加倍;时值减半;音符变长;音符变短
k-ocultar@让所选内容在纸上看不见，但不删除。电脑上按 V 键。@隐藏;藏起来;设为不可见;隐藏休止符;隐藏元素;隐藏音符;看不见的音符
k-repetir@复制所选的一段，紧接着贴在后面。@重复所选区域;重复小节;复制这一段到后面;重复选中的
k-pauta@把音符移到上方或下方的谱表，符杠不变。@移到上方谱表;移到下方谱表;跨谱表的音符;双手交叉
k-navegar@在乐谱里移动：翻页、开头和结尾。@下一页;上一页;第一页;最后一页;去结尾;去开头
p-quebra@从这个小节起，把音乐送到下一行或下一页。@换行符;换行;分行;分页符;分页;分节符;换页;另起一行;另起一页
p-travar@让小节固定在同一行，或把一个小节移到相邻的行。请先选中小节。@锁定谱行;固定一行;从选区创建谱行;小节移到下一行;小节移到上一行
p-acidentes@包含所有变音号。四分之一音、圆括号和方括号在面板的“更多”按钮里。@变音号;临时记号;提醒用临时记号;带括号的临时记号;四分之一音;微分音;升降号
p-andamento@让音乐渐快或渐慢，或回到原速：rit.、accel.、a tempo。@渐慢;渐快;rit;rall;accel;a tempo;回原速;慢慢变慢;慢慢变快;速度转换;原速
p-tecnica@写演奏方法：pizz.、arco、con sordino。@拨奏;拨弦;pizz;恢复用弓;拉奏;弱音器;加弱音器;con sordino;用弓杆;靠近琴马;演奏技巧
p-altura@放高两个八度或低两个八度的记号，以及音域：最低和最高的音。@15ma;高两个八度;低两个八度;22ma;音域;声音范围;最低音和最高音
p-digitacoes@放弦的编号和吉他手指：p、i、m、a。@弦线编号;弦号;带圈的弦号;p i m a;吉他右手手指;拇指把位
p-cabecas@改变符头的样子：叉形、菱形、三角形。@符头;叉形音符;菱形音符;音符的形状;x 形符头
p-ornamentos@放颤音、波音和回音。@装饰音记号;装饰音;颤音;波音;回音;音符上的装饰;tr
p-acordeao@放手风琴的音栓和记号。@手风琴;手风琴音栓;班多钮;六角手风琴
p-colchetes@在左边用花括号或方括号连接谱表。@括号;花括号;钢琴的大括号;方括号;连接谱表;谱表分组;左边的括号;连谱号
p-fermata@让音或休止符比写的更长。@延音记号;延长记号;延长号;自由延长;加延长记号;把音拖长;停在这个音上;fermata;弧形中间一点的记号;弧线加一点
p-respiracao@标明在哪里呼吸或停断：呼吸记号和停顿。@呼吸记号;换气;换气记号;停顿;在哪里呼吸;呼吸与停顿
p-arpejo@放和弦的琶音和音符之间的滑音。@琶音;滑音;glissando;分解和弦;从一个音滑到另一个音
p-ornamentais@在音符前后放小音符：短倚音、长倚音。@倚音;短倚音;长倚音;音符前面的小音符;小装饰音;前倚音;后倚音
p-tremolo@很快地重复一个音，或在两个音之间交替。@震音;滚奏;滚鼓;符干上的短线
p-harpa@放竖琴踏板图。@竖琴;竖琴踏板;踏板图
p-violao@放推弦、横按、手掌闷音、颤音等弦乐记号。@吉他记号;推弦;弯音;横按;大横按;变调夹;摇把;击弦;勾弦;手掌闷音;闷音
p-gaita@放风笛的装饰音。@风笛;苏格兰风笛;风笛装饰音
p-sinos@放手铃的记号。@手铃;手摇铃;小铃铛
p-barra-ligacao@把八分音符和更短的音符连起来或分开。@符杠;八分音符的横杠;连接八分音符;分开八分音符;无符杠;断开符杠;符尾;联结符杠
p-pedal@标明在哪里踩下和松开钢琴踏板。@踏板;钢琴踏板;ped;松开踏板;踏板记号;延音踏板
p-linhas@包含覆盖一段的线：颤音、文字、任其振动、揉弦。@线性记号;颤音线;带文字的线;虚线;任其振动;揉弦;线条
p-adicionar@显示还没放进来的面板，创建您自己的，并查找符号。@添加面板;更多面板;创建面板;自定义面板;搜索面板
d-pauta@改变谱表：线的数量、六线谱、大小、乐器名称。@谱表属性;六线谱;吉他谱;tab;小一点的谱表;谱表的线;改乐器名称;谱表类型
d-compasso@改变小节的实际时长（比如弱起）和计数方式。@小节属性;弱起;弱起小节;不完整小节;不规则小节;小节时长;小节不计数
d-imagem@把图片放进框体。如果没有框体，请在 添加 > 框体 里创建一个。@图像;图片;插入图片;乐谱里的照片;标志;插图
d-trocar@把整行谱表的乐器换成另一件。@替换乐器;换乐器;更换乐器;改乐器
d-som-acordes@选择和弦符号用什么乐器发声: 钢琴、管风琴、吉他、与谱表相同或其他乐器。也可以在和弦符号的属性和混音器里选择。@和弦的音色;和弦的乐器;换和弦的乐器;更改和弦的声音;改变和弦的音色;用管风琴弹和弦;和弦用管风琴的声音;和弦换成别的声音;和弦符号用别的音色;用吉他弹和弦;用其他乐器播放和弦;和弦是钢琴的声音
d-kit@选择每件打击乐器的线、符头和按键。@自定义套组;修改架子鼓;鼓的位置;每个鼓的线;加载鼓组;鼓组
d-cordas@改变吉他或贝斯各弦的定音。@调弦;琴弦定音;吉他调弦;吉他定弦;开放调弦;特殊调弦;改琴弦
s-pautas-vazias@隐藏在这一谱行里不演奏的乐器的谱表。没有选中任何东西时出现。@隐藏空谱表;隐藏空行;没有音符的谱表;隐藏不演奏的乐器
s-espera@把好几个休止小节合成一个，上面写数字。@多节休止;多小节休止;休止小节;合并休止;连续休止的小节
s-numeros@在所有小节或只在每行开头显示小节号，并决定放在哪里。转换来的乐谱下方有“给所有小节编号”；在手机上，它在其他提示之后出现。@小节号;小节编号;小节数字;显示小节号;小节是第几个;第几小节;给所有小节编号;每个小节都显示编号;每小节一个号码;数小节
b-movimentos@让每个乐章的小节都从 1 开始编号，而不是从乐谱开头一直数到结尾。需要不止一个乐章：在下一个乐章开始的地方放一个分节符。转换来的乐谱下方也有同样的选择。@按乐章编号;按乐章给小节编号;每个乐章的小节号;重新开始小节编号;重置小节号;每个乐章从1重新编号;每个乐章从第一小节开始;小节号从1重新开始
s-cabecalho@写在每一页的上面和下面：页码、标题、版权。@页眉;页脚;页码;每页都有的文字;下方版权
s-swing@让八分音符带摇摆感。@swing;摇摆;摇摆八分音符;爵士;爵士摇摆;shuffle;三连音感觉
s-fonte@改变乐谱里音符和文字的样子。@乐谱字体;字体;音符的样子;换字体;字形
s-nomes@显示、隐藏或缩写谱表左边的乐器名称。@乐器名称;隐藏乐器名称;谱表左边的名字;缩写名称
t-formatar@改变您正在写的文字：粗体、斜体、大小和字体。@粗体;斜体;下划线;文字大小;字号;文字的字体;上标;下标
t-especiais@在文字里放音乐符号。@特殊字符;文字里的符号;文字里的音符;文字里的升号
t-estrofe@在第一段歌词下面开始写第二段。@第二段歌词;第二段;多段歌词;加一段歌词;第三段歌词
t-melisma@用连字符分开音节，用线把一个音节拉到好几个音上。@拖腔;歌词连字符;分开音节;歌词延长线;一个字唱几个音;一字多音
t-espaco@在音节内加一个空格，不跳到下一个音符：Ctrl+空格，Mac 上是 Option+空格。只按空格会到下一个音符；Shift+空格回到上一个。@歌词里加空格;歌词空格;音节内空格;空格不跳到下一个音符;一个音符两个词;一个音符两个字
pr-cor@改变所选内容的颜色。@颜色;上色;改颜色;彩色音符;音符颜色;涂色
pr-pequena@让音符变小，比如提示音符。@小音符;小尺寸;音符小一点;小符头;提示音符
f-idioma@改变 Melodraft 的语言。@语言;换语言;中文;language
f-atalhos@显示并修改每个功能的按键。@快捷键;键盘快捷键;组合键;改快捷键
f-aparencia@改变浅色或深色主题、颜色和应用文字的大小。@主题;深色主题;深色模式;夜间模式;暗黑模式;高对比度;应用外观
f-autosave@每隔几分钟，自动在此设备上保留一份未保存内容的副本。@自动保存;自动存盘;自己保存
a-novidades@告诉您 Melodraft 每个版本有哪些变化。@更新内容;有什么变化;有什么新功能;新版本;应用版本;更新记录;更新
a-vitrine@在另一个标签页打开音乐人、老师、乐队、学校和制琴师发布个人资料的页面。只有发布的人才需要创建账号。@Vitrine;宣传自己;宣传我的乐队;发布个人资料;找音乐老师;找乐手
a-apoiar@按您愿意的金额，帮助 Melodraft 继续在线。@支持;捐款;捐助;赞助
a-original@在乐谱旁边显示转换过的照片或 PDF。@原件;看原来的照片;和 pdf 对照;照片放旁边
a-conferir@列出转换时可能读错的小节。@检查;转换的错误;可疑的小节;可疑的音符
a-gravar-aba@录下浏览器标签页的声音并写出乐谱。只在电脑的 Chrome 和 Edge 里可用。个别音可能出错。@录制标签页的声音;浏览器的声音;录下视频的声音
a-instalar@把 Melodraft 作为应用装到设备上。@安装;安装应用;应用;主屏幕图标;不联网使用;离线使用
`;

/** English = Chinese, for the names and places that are not a menu's */
const NAMES = `
Palettes=符号面板
Clefs=谱号
Key signatures=调号
Time signatures=拍号
Repeats & jumps=反复与跳跃
Barlines=小节线
Articulations=运音法记号
Note bar=音符栏
Draw=手写
Draw with the pen=用笔手写
Sharp=升号
Flat=降号
Rest=休止符
Augmentation dot=附点
Tie=延音线
Top bar=顶部栏
Play=播放
Metronome=节拍器
Edit=编辑
Paste half duration or Paste double duration=半时值粘贴 或 倍时值粘贴
Paste at half or double length=以一半或两倍时值粘贴
Right-click a note=右键点击音符
Select=选择
Hold a finger on the note=长按音符
Select similar=选择相似内容
Similar=相似内容
Similar on this staff=此谱表上的相似内容
More…=更多…
View=视图
Toolbars=工具栏
Show=显示
Show what is not printed=显示不打印的内容
Bottom bar=底部栏
Page view=多页视图
☰=☰
View mode=视图方式
Continuous view (horizontal)=单行连续视图
Continuous view (vertical)=垂直连续视图
Zoom=缩放
Pinch the score with two fingers=用两指在乐谱上张开或捏合
Zoom in=放大
Zoom out=缩小
Page width=页宽
Whole page=整页
Two pages=双页
Concert pitch=标准音高
Add=添加
Notes=音符
Intervals=音程
Tuplets=连音
Measures=小节
Frames=框体
Stretch=小节宽度
C to B=C 到 B
Notes by letter=用字母写音符
Add C to chord=向和弦添加C
Add to chord=添加到和弦
Format=格式
Reset shapes and positions=重置形状和位置
Reset=重置
Load style… or Save style…=加载样式… 或 保存样式…
Load or save style=加载或保存样式
Tools=工具
Voices=声部
Exchange voices=交换声部
Fill with slashes=用斜线填充小节节拍
Slash notation=斜线记谱
Enharmonic spelling=异名同音记谱
Duration=时值
Note duration=音符时值
Whole note=全音符
Half note=2分音符
Quarter note=4分音符
Eighth note=8分音符
16th note=16分音符
32nd note=32分音符
64th note=64分音符
Double whole note=二全音符
Customize toolbar=自定义工具栏
Longa=四全音符
Natural=还原号
Double sharp and double flat=重升号和重降号
Double sharp=重升号
Double flat=重降号
Voice 1=声部1
Voice 2=声部2
Voice 3=声部3
Voice 4=声部4
Flip direction=翻转方向
Input by note name or Input by duration=按音名输入 或 按时值输入
Input modes=输入方式
Input by note name=按音名输入
Input by duration=按时值输入
Rhythm only (not pitch)=节拍编辑（非音高）
Re-pitch existing notes=重调现有音符的音高
Real-time (metronome)=实时（节拍器）
Real-time (foot pedal)=实时（踏板）
Insert=插入
Loop playback=循环播放
Set loop marker left=光标处设循环起点
Playback settings=播放设置
Set loop marker right=光标处设循环终点
Rewind=倒回
Tempo and playback speed=速度和播放速度
Playback speed=播放速度
Enable count-in when playing=播放时启用预备拍
Count-in=预备拍
Enable MIDI input=启用MIDI输入
MIDI keyboard=MIDI键盘
Audio & MIDI=音频与MIDI
Preferences…=偏好设置…
Written pitch=谱面音高
MIDI input pitch=MIDI输入音高
Sounding pitch=实际音高
Play repeats=播放反复记号
Play chord symbols=播放和弦记号
Hear playback when editing=边编辑边听回放效果
Pan score automatically=自动跟随光标
Keyboard=键盘
↑ and ↓ arrows=↑ 和 ↓ 方向键
Arrows=方向键
Move the note up or down=上移或下移音符
Up=上移
Down=下移
Up octave=上移八度
Down octave=下移八度
Q or W=Q 或 W
Double or halve the duration=时值加倍或减半
Double duration=时值加倍
Halve duration=时值减半
Properties=属性
General=通用
Visible=可见
Hide=隐藏
R=R
Copy and then Paste=拷贝，然后 粘贴
Repeat selection=重复所选区域
Ctrl+Shift+↑ or ↓=Ctrl+Shift+↑ 或 ↓
Cut and then Paste=剪切，然后 粘贴
Move to another staff=移到另一行谱表
Move to staff above=移往上方谱表
Move to staff below=移往下方谱表
Home, End, Page Up and Page Down=Home、End、Page Up 和 Page Down
Drag the score with a finger=用手指拖动乐谱
Move through the pages=在页面间移动
Layout=版面
Line and page breaks=换行和分页
System break=换行符
Page break=分页符
Section break=分节符
Move to system=移到谱行
Keep measures on a line=把小节固定在一行
Move measure(s) to previous system=将小节移至上一谱行组
Move measure(s) to next system=将小节移至下一谱行组
Lock selected system=锁定所选谱行
Create system from selection=从选区创建谱行
Accidentals=变音号
Add parentheses to element=向元素添加圆括号
More=更多
Add brackets to accidental=向变音号加括号
Tempo=速度符号
rit., accel. and a tempo=rit.、accel. 和 a tempo
rit.=rit.
rall.=rall.
accel.=accel.
a tempo=回原速
Metric modulation=节拍转换
Text=文本
Pizzicato, arco and mute=拨奏、拉奏和弱音器
Pizzicato=拨奏
Arco=拉奏
With a mute=加弱音器
Pitch=音高
Two octaves and ambitus=两个八度和音域
15ma alta=倍高八度
15ma bassa=倍低八度
Ambitus=音域
Add palettes=添加面板
Fingerings=指法
String number and guitar fingers=弦号和吉他手指
String number=弦线编号
Noteheads=符头
Ornaments=装饰音记号
Accordion=手风琴
Brackets=括号
Breaths & pauses=呼吸与停顿
Fermata=延音记号
Short fermata=短延音记号
Long fermata=长延音记号
Arpeggios & glissandos=琶音与滑音
Grace notes=倚音
Tremolos=震音
Harp=竖琴
Guitar=吉他
Standard bend=标准弯音
Pre-bend=预弯音
Grace note bend=倚音弯音
Slight bend=轻微弯音
Dive=潜音
Dip=沾音
Scoop=舀音（爵士下倚音）
Capo=变调夹
Barré line=横按线
Palm mute=手掌闷音
Bagpipe embellishments=风笛装饰音
Handbells=手铃
Beam properties=符杠属性
Beams=符杠
Auto beam=自动设置符杠
No beam=无符杠
Join beams=联结符杠
Break beam left=断开左侧符杠
Piano pedal=钢琴踏板
Pedal (with ped and line)=右踏板（带有Ped字样及线条）
Pedal (with ped and asterisk)=右踏板（带有Ped字样及星号结尾）
Pedal (straight hooks)=右踏板（直尾钩）
Lines=线性记号
Create custom palette=创建自定义面板
Search palettes=搜索面板
Right-click a measure=右键点击小节
Staff/Part properties…=谱表/分谱属性…
Hold a finger on the measure=长按小节
Staff properties=谱表属性
Measure properties…=小节属性…
Measure properties=小节属性
Right-click a frame=右键点击框体
Image=图像
Hold a finger on a frame=长按框体
The instrument's cog=乐器的齿轮
Sound of the chords=和弦的音色
Replace instrument=替换乐器
Right-click a percussion measure=右键点击打击乐小节
Customize kit…=自定义套组…
Hold a finger on a percussion measure=长按打击乐小节
Customize kit=自定义套组
String tunings=调弦
Score appearance=乐谱外观
Automatically hide all empty staves=自动隐藏所有空谱表
Hide empty staves=隐藏空谱表
Style=样式
Rests=休止符
Multimeasure rests=多节休止
Measure numbers=小节号
Header & footer=页眉与页脚
Score=乐谱
Swing settings=Swing设置
Swing=Swing
Score font=乐谱字体
Instrument names=乐器名称
Text bar=文本栏
Bold, italic, size=粗体、斜体、大小
Bold, italic and size=粗体、斜体和大小
Bold face=粗体
Italic=斜体
Underline=下划线
Strikethrough=删除线
Subscript=下标
Superscript=上标
Insert special characters…=插入特殊字符…
Special characters=特殊字符
While writing lyrics=写歌词时
Enter=回车键
Second verse=第二段歌词
Hyphen or underscore=连字符或下划线
Lyrics hyphen and line=歌词的连字符和线
Space in syllable=音节内空格
Appearance=外观
Color=颜色
Cue size=缩小化元素
Language=语言
Shortcuts=快捷键
Keyboard shortcuts=键盘快捷键
App appearance=应用外观
Save & publish=保存与发布
Auto save=自动保存
Help=帮助
Home=主页
What’s new=更新内容
Number measures by movement=按乐章给小节编号
Support us=支持我们
Vitrine, the musicians’ page=音乐人 Vitrine
Vitrine=Vitrine
Support Melodraft=支持 Melodraft
Side bar (at the bottom on a phone)=侧边栏(手机上在底部)
Original=原件
Open from the cloud…=从云端打开…
How it works=使用说明
Google Drive and OneDrive: how it works=Google Drive 和 OneDrive 使用说明
Original beside the score=原件放在乐谱旁
Review=检查
Review the conversion=检查转换结果
File=文件
Convert file…=Convert file…
Record a tab=录制标签页
Browser menu=浏览器菜单
Install Melodraft=安装 Melodraft
`;

/** The words a text is cut into (askCut.ts). One missing here only makes a longer piece of the text */
const WORDS = `
空格
音符 小节 乐谱 谱子 记号 和弦 和弦图 乐器 播放 歌词 唱词 输入 八度 高八度 低八度 保存 显示 面板 符号 粘贴 文字 文件 文件名 隐藏 藏起来 踏板 数字 速度 速度记号 吉他 属性 一段 段 钢琴 手指
指法 名称 名字 乐器名 曲名 歌名 复制 拷贝 插入 一行 行 设置 内容 自动 自动保存 声音 括号 花括号 方括号 大括号 连接 八分音符 四分音符 二分音符 十六分音符 多余 短促 紧凑 断开 换气 一口气
三个一组 三个 一组 副歌 加长 每分钟 弧形 弧线 空缺 拆开 另一台 第几 固定 降号 大号 可以编辑 不规则 音组 三十二分音符 六十四分音符 全音符 4分音符 8分音符 16分音符 32分音符 64分音符
2分音符 二全音符 四全音符 样式 选择 选中 全选 键盘 反复 反复记号 视图 倚音 前倚音 后倚音 短倚音 长倚音 音量 删除 删掉 删 打开 重复 屏幕 休止符 休止 四分休止符 八分休止符 节拍 节拍器 编辑
交换 对调 互换 装饰 装饰音 标记 转换 标题 副标题 文本 文本框 音乐 排练 排练号 排练字母 演奏 更多 分开 外观 创建 恢复 开头 开始 延长 延长记号 延音记号 延长号 延音线 连音线 连线 圆滑线
同音连线 工具 工具栏 栏 方向 循环 移到 自定义 字符 编号 位置 低音 去掉 大小 照片 图片 图像 插图 使用 关闭 连续 字体 字 快捷键 上方 下方 作曲 作曲者 作词 作者 编曲 说明 所有 全部 字母
段落 慢慢 模式 合并 放大 缩小 缩放 每行 移动 检查 选区 拍子 拍 几拍 安装 相似 打击乐 元素 方式 三度 四度 五度 六度 预备拍 上移 下移 弱音器 符头 手风琴 呼吸 呼吸记号 特殊 斜体 粗体 下划线
颜色 彩色 应用 分析 生成 作品 乐手 表情 末尾 最后 区域 变调夹 分解 节奏 整理 分组 视频 打印 打印机 取消 剪切 音色 音色库 版面 结尾 同时 最近 标签页 可见 不可见 标准 实际 音程 形状 还原
还原号 本位音 时值 加倍 减半 临时 临时记号 变音号 音域 停顿 竖琴 摇摆 爵士 语言 中文 支持 原件 右手 左手 双手 手 鼓棒 鼓法 左右手 顺序 罗马数字 纳什维尔 和声 歌曲 歌 音节 自由 力度
力度记号 强弱 渐强 渐弱 渐快 渐慢 越来越响 越来越轻 越来越 逐渐 张开 之间 三连音 二连音 四连音 五连音 六连音 七连音 连音 空间 空白 空 移除 移调 转调 换调 改调 升调 降调 变调 纸张 纸 工作
工作区 副本 导出 扫描 扒谱 识别 录音 录 录制 版权 撤销 撤回 退回 偏好设置 选项 配置 历史 手册 说明书 跳跃 旁边 相同 网上 朋友 一起 协作 发送 发 分享 发布 密码 一部分 退出 一半 时间
时间轴 架子鼓 鼓 鼓谱 鼓组 按钮 布局 格式 规则 默认 前面 后面 中间 垂直 水平 宽度 填充 等音 异名 改成 类型 改变 回到 回 另起 锁定 左边 右边 震音 闷音 手掌闷音 线条 线性记号 线 搜索 查找
找 替换 更换 换 琴弦 弦 弦号 上标 下标 主题 深色 暗黑 夜间 向导 可疑 浏览器 大拇指 拇指 食指 中指 无名指 小指 指板 品格图 按法 进行 伴奏 下面 上面 提取 谁 评论 注释 备注 术语 性格 中途
谱表 谱行 总谱 分谱 六线谱 吉他谱 快板 快 慢 响 轻 高 低 升 降 升号 重升号 重降号 半音 全音 音 乐句 连奏 直线 铅笔 增加 减少 拆分 切开 女高音 女低音 男高音 重组 修正 数量 新建 从头开始
从头 模板 存档 存盘 丢失 换个 重命名 下载 电脑 手机 pdf 乐队 合唱 项目 著作权 信息 刚才 操作 重做 别处 清除 擦除 整个 整份 整页 混音器 调音台 静音 关掉 长笛 小提琴 中提琴 大提琴 单簧管
萨克斯 小号 盲文 盲人 视障 细节 记录 筛选器 筛选 过滤 管理 插件 扩展 功能 谱号 高音谱号 低音谱号 中音谱号 次中音谱号 调号 拍号 调性 高音 三拍子 四四拍 四三拍 圆舞曲 一房 二房 尾声 小节线
双小节线 双线 终止线 粗线 小节号 运音法 断奏 跳音 重音 保持音 强音 短跳音 上弓 下弓 弓法 奏法 附点 点 听 试听 放出来 咔嗒声 云端 云盘 备份 同步 多人 两个人 实时 邮件 微信 旋律 麦克风 话筒
音源 账号 登录 注册 忘记 链接 b站 上次 程序 结束 批量 列表 导航 缩略图 总览 表格 地图 曲式 结构 状态栏 灰色 找回 连续视图 分页 换行 换页 分行 翻页 页面 页边距 页码 页眉 页脚 页宽 页
实际音高 音高 发声 移调乐器 叠加 重叠 间距 拉伸 拉开 收紧 太挤 挤 重置 加载 声部 斜线 音名 符干 符尾 符杠 向上 向下 翻转 循环播放 倒回 倒数 播放速度 midi 电钢琴 电子琴 升高 降低 变长
变短 跨 交叉 下一页 上一页 第一页 最后一页 四分之一音 微分音 第一 第二 第三 唱 吹 弹 拿掉 拿 太大 太小 太高 太低 提琴 人声 人 男低音 小调 大调 消失 出现 昨天 今天 明天 跳到 跳 拨 踩
踩住 拖 拖住 停 刹车 清楚 特别 调大 调小 调高 调低 变大 变小 变 红色 黄色 黑色 蓝色 学 画 涂 贴 缺 缺少 少 多 半 全 一 二 三 四 五 六 七 八 九 十 两 主歌 校徽 每张 每个 每 长号
代替 继续 原位 另一 另一个 本来 嗓子 舒服 合适 尺寸 单独 之前 之后 前 后 翻 断 斜杠 波浪线 贝斯 军鼓 定音鼓 双簧管 小提琴手 吉他手 歌手 指挥 逗号 国 店 书 买 吃 天气 新闻 分数 总 组
词 谱 调 转 看 说 读 读取 叫 快速 稍微 一点 一遍 两遍 再来 以前 上去 下来 升上去 直 粗 细 干 短 长 大 小 新 旧 满 紧 松 近 远 横 竖 正 反 倒 斜 圆 尖 声 光标 小地图 缩小版
缺了 漏 错 乱 歪 一样 按 点击 拖动 挪动 移 换成 原速 回原速 拨奏 拨弦 拉奏 弓杆 琴马 技巧 叉形 菱形 三角形 颤音 波音 回音 音栓 班多钮 六角 琶音 滑音 滚奏 滚鼓 踏板图 推弦 弯音 横按
大横按 摇把 击弦 勾弦 风笛 苏格兰 手铃 手摇铃 铃铛 横杠 松开 任其振动 揉弦 虚线 弱起 不完整 计数 标志 调弦 定音 定弦 开放 空谱表 多节休止 swing shuffle 字形 缩写 字号 第二段
第三段 多段 拖腔 连字符 延长线 涂色 上色 小音符 提示音符 提示 组合键 对比度 教程 入门 怎么开始 学习 捐款 捐助 赞助 原来 对照 错误 主屏幕 离线 联网 数字低音 通奏低音 级数 具像化 8va 8vb
15ma 22ma 学生 孩子 老师 管风琴 解锁 左右 总是 用法
`;
const set = (text: string) => new Set(text.split(' '));
const EMPTY = set(
  '我 你 您 他 它 想 要 想要 我想 我要 需要 把 怎么 怎样 如何 怎么办 的 地 得 了 吗 呢 吧 啊 在 里 里面 给 让 请 帮 帮我 可以 能 能不能 能够 会 哪里 在哪 哪儿 哪个 哪 什么 这个 那个 这 那 这里 那里 一个 一下 两个 几个 个 有 没有 是 不是 用 来 去 放 放上 放在 加 加上 添加 写 写上 标 标上 标出 标明 弄 做 做成 和 或 或者 与 跟 到 就 都 也 还 很 更 再 上 中 为 从 对 向 并 而 又 着 过 些 一些 只 只要 应该 不 不要 知道 时 时候 所选 您的 我的 自己 别的 东西 变成 成 出来 起来 应用里 们 但 但是 方 地方 出 那么 这么 好 太 样 样子 份 首 条 张 才 完 先 以后 当 得更 一直 某 该 被 像 于 之 以 第 次 下 本 件 进 某个 那种 这种 这样 那样 原来 应当',
);

const chinese: AskOther = {
  says: SAYS,
  names: NAMES,
  words: {
    empty: EMPTY,
    around: set('音符 乐谱 谱子 歌曲 歌 音乐 作品 钢琴 吉他 小提琴 长笛 学生 孩子 右手 左手 手'),
    deletes: /^(删|删除|删掉|去掉|移除|清除|擦除)$/,
    stem: (word) => word,
    cut: cutter(WORDS, EMPTY),
  },
  texts: {
    title: '您想在 Melodraft 里做什么？',
    clear: '清空',
    close: '关闭',
    begin: '查找 Melodraft 的功能',
    beginHint: '用您自己的话写出想做的事，不知道准确的名称也没关系。这不是互联网搜索：这里只能找到 Melodraft 的功能。',
    examples: ['这个调对我来说太高了', '钢琴比人声还响', '每个乐手一份自己的谱子', '给学生把每个 do 涂上颜色', '我想标上手指', '删除小节'],
    menuCalls: (text) => `菜单里把“${text}”叫作这个名称。`,
    menuSame: '这就是菜单里的名称。',
    menuName: '这是菜单里的名称。',
    which: '您想要哪一个？',
    seeAll: (name) => `查看全部：${name}`,
    where: '在哪里',
    whereMenu: '在哪里：从这里开始',
    menuButton: '菜单',
    pencil: '铅笔（在上方）',
    more: '更多',
    useNow: '马上使用',
    openPalette: '打开面板',
    openPanel: '打开面板',
    open: '打开',
    showInMenu: '在菜单里显示',
    needScore: '要使用它，请先打开一份乐谱。',
    needSelection: '要使用它，请先在乐谱里选中想放的位置。',
    notNow: (why) => `现在不能使用：${why}`,
    not: '不是这个？',
    themesTitle: '选择一个主题',
    themesHint: '功能按用途分好了类。',
    maybe: '可能是其中一个',
    maybeOne: '是这个吗？',
    maybeHint: (text) => `“${text}”可以对应好几个功能。您想要哪一个？`,
    maybeOneHint: (text) => `不确定是否理解对了“${text}”。`,
    maybeModel: '不太确定您的意思。是其中一个 Melodraft 功能吗？',
    near: 'Melodraft 里最接近的',
    nearHint: '不确定是不是这个。这里只有 Melodraft 的功能，无法回答其他方面的问题。',
    deleting: '要删除，请在乐谱里选中它，然后使用“删除”。',
    none: '都不是',
    back: '回到选项',
    backThemes: '回到主题',
    cannot: 'Melodraft 做不到这个',
    canInstead: '您可以这样做',
    unknown: '在 Melodraft 里没有找到',
    unknownHint: (text) => `这里只能找到 Melodraft 的功能，没有与“${text}”对应的。请换个说法，或选择一个主题。`,
    saidSure: (name) => `找到了：${name}。`,
    saidMaybe: (n) => `${n} 个选项。`,
    modelReady: '在这里回答的是 AI。',
    modelReadyMore: '它只了解 Melodraft 的功能，也可能会出错。它在这台设备上运行，您在这里写的内容不会发送出去。',
    modelComing: (part) => (part ? `正在下载 AI（18 MB，仅第一次）：${part}%` : '正在打开 AI…'),
    modelComingMore: '下载完成之前，由词典来回答。',
    modelFailed: '这次没能打开 AI。',
    modelFailedMore: '现在由词典回答。请重新打开搜索再试一次。',
    themes: {
      notas: '写音符', texto: '文字、歌词与和弦', sinais: '记号与表情', compassos: '小节与调', som: '声音',
      tela: '屏幕与面板', trocar: '移动与修改', app: '帮助与设置', pagina: '页面外观', arquivo: '打开、保存与打印',
    },
  },
};
export default chinese;
