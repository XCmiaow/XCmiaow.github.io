# 硅基余烬｜品牌内容与科研课程平台

这是一个基于 Astro 6 的双语品牌站、公开简历与科研课程平台。

- `/` 与 `/en/`：品牌首页，集中展示个人介绍、经历、项目、文章、资源和联系方式。
- `/profile/` 与 `/en/profile/`：独立的公开简历入口。
- `/silicon-ashes/courses/ai-research-efficiency/`：12 小时中文完整课程。
- 英文课程入口明确说明：完整教学内容为中文。

## 产品定位

- 品牌优先：硅基余烬是站点主叙事，课程与资源服务于长期内容沉淀。
- 方法优先：课程约 60% 讲方法、40% 做产品实践，不做工具功能堆砌。
- 科研通用：面向广泛科研人员，案例与练习以化学、化工教师为主。
- 证据可核验：公开简历、材料、证书与项目说明通过结构化引用关联。
- 线下优先：课程适合 12 小时线下授课，同时保留自学目录、答案、讲师提示与打印讲义。

## 技术栈

- Astro 6 + TypeScript
- Astro Content Collections + MDX
- 统一品牌、文档与课程 Layout
- Playwright 浏览器 QA
- ESLint、Prettier、Husky、lint-staged
- GitHub Pages / GitHub Actions

## 目录结构

```text
src/
  components/
    course/                    # 统一教学块
    silicon-embers/            # 品牌站组件
  content/
    blog/                      # 双语文章
    course/                    # 六个中文课程单元（MDX）
  data/                        # 路由、品牌、课程、简历与证据目录
  layouts/                     # Document / Brand / Course / Print Layout
  pages/                       # 品牌、简历、课程与兼容路由
  styles/                      # 全局、品牌与课程样式
scripts/
  course-content-qa.mjs        # 720 分钟、产品比例、来源与发布门禁
  course-route-qa.mjs          # 课程路由、首页链接与 sitemap
  route-contract-qa.mjs        # 公共路由契约
  qa-check.mjs                 # 浏览器行为检查
public/
  assets/                      # 经审核的公开图片与证明材料
```

## 常用命令

```bash
npm run dev
npm run build
npm run lint
npm run format:check
npm run typecheck
npm run check
```

课程发布前额外运行：

```powershell
$env:COURSE_RELEASE='1'; node scripts/course-content-qa.mjs
node scripts/course-route-qa.mjs
```

## 主要页面

- 首页：`/`、`/en/`，个人介绍、经历、作品、文章和联系。
- 作品档案：`/projects`、`/en/projects`，核心作品与补充实践。
- 学术档案与材料：`/profile`、`/materials` 及对应英文页面。
- 文章：`/silicon-ashes/writing/` 及对应英文页面。
- 资源：`/silicon-ashes/resources/` 及对应英文页面。
- 课程：`/silicon-ashes/courses/ai-research-efficiency/`，中文正文及英文说明入口。

旧品牌首页、旧博客、重复课程网关、公众号/关于、独立证书墙及小型实践页均已删除；内容统一到维护中的入口。

## 内容维护

### 文章

在 `src/content/blog/` 新增 Markdown；文章 canonical 位于 `/silicon-ashes/writing/`。

### 课程

在 `src/content/course/` 维护六个 MDX 单元。frontmatter 记录时长、产品时间、前置单元、目标、交付物、官方来源与复核日期。正文教学块复用：

- `Concept`
- `Analogy`
- `Checkpoint`
- `Exercise`
- `ProductDemo`
- `InstructorNote`

### 品牌资源

在 `src/data/siliconAshesResources.ts` 的统一注册表维护。每条资源必须属于固定 category；`getResourceIndexGroups(lang)` 自动派生分组，不维护第二份列表。

### 简历与证据

公开页面只使用脱敏数据。禁止提交学号、证件号、出生日期、私人联系方式、未公开论文与未脱敏实验数据。

## QA 覆盖

最终门禁覆盖：

- Astro 构建、ESLint、Prettier 与类型检查
- 路由契约、canonical、sitemap 与 PWA
- 课程 6 单元 / 720 分钟 / 产品时间 240–300 分钟
- WorkBuddy 专属时间不超过 60 分钟
- 产品内容官方来源与复核日期
- 品牌 shell、导航、复制按钮与动画生命周期
- 内部链接、移动端溢出、点击目标、打印与公开隐私

## 部署

GitHub Actions 只有在完整门禁通过后才构建并发布 `dist/`。本地发布前运行：

```bash
npm ci
npm run check
npm run build
```

更详细的维护规则见 `docs/content-workflow.md` 与 `docs/silicon-embers-development.md`。

## Internal design system

Run `npm run dev` and open `/_internal/design-system` to inspect the shared typography, theme tokens, controls, project cards and scientific media in the actual site shell. The route is excluded from production static paths. Use the existing theme and display settings to inspect both appearances and motion preferences.

Continuous gravity navigation is initially enabled for the bilingual homepage, profile, project archive and six project details. Other public pages keep the shared background but use normal document navigation until their interactive lifecycle is verified. The browser QA checks identity of the persisted scene and its canvas nodes; it also checks search and display settings after navigation.

The public visual shell uses one gravity intensity for every screen route, with device-based rendering quality rather than page-based brightness. All regular public pages share BrandNav, with optional secondary resume and contact links. BrandNav and the resume screen toolbar share HeaderTools (language slot, theme, then search). The homepage motto, copyright treatment and responsive masthead share the same brand system. Print output excludes the visual background and site chrome.
