export const featuredCaseStudies = {
  bioisosteres: {
    zh: {
      label: 'RESEARCH / COMPUTATIONAL CHEMISTRY',
      question:
        '在比较苯环与替代骨架时，如何同时描述取代基出口的空间方向、相对位置和构象变化，而不是仅比较单个静态结构？',
      steps: [
        ['01', '结构定义', '明确取代模式、连接位点与待比较的几何对象。', 'RDKit'],
        ['02', '构象生成', '构建候选构象，使用不同计算层级处理结构与能量。', 'RDKit / xTB / Gaussian'],
        ['03', '几何评价', '提取出口向量与相对几何关系，在一致定义下比较骨架。', 'Exit vectors'],
        ['04', '系综与核验', '分析构象选择、计算模型和几何目标对筛选的影响。', 'Conformer ensembles'],
      ],
      scope: '方法学示意，展示研究逻辑而非具体筛选结果。',
      reading: '研究的目标是建立可解释的几何筛选方法。几何相似性本身不等于生物活性、结合亲和力或合成可行性。',
    },
    en: {
      label: 'RESEARCH / COMPUTATIONAL CHEMISTRY',
      question:
        'How can scaffold comparisons account for the spatial direction and relative position of substituent exit vectors, alongside conformational variation, rather than relying on one static structure?',
      steps: [
        [
          '01',
          'Structure definition',
          'Specify substitution patterns, attachment sites and geometric objects to compare.',
          'RDKit',
        ],
        [
          '02',
          'Conformer generation',
          'Generate conformers and use multiple computational levels to handle structures and energies.',
          'RDKit / xTB / Gaussian',
        ],
        [
          '03',
          'Geometric evaluation',
          'Extract exit vectors and relative geometry under consistent definitions.',
          'Exit vectors',
        ],
        [
          '04',
          'Ensembles and checks',
          'Assess the effects of conformer choice, computational models and geometric objectives.',
          'Conformer ensembles',
        ],
      ],
      scope: 'Method schematic, not a presentation of screening results.',
      reading:
        'The aim is an interpretable geometric screening method. Geometric similarity alone does not establish biological activity, binding affinity or synthetic feasibility.',
    },
  },
  engiflow: {
    zh: {
      label: 'ENGINEERING / CROSS-SOFTWARE AGENTS',
      question:
        '如何将需要反复切换专业软件、转换数据格式、检查计算结果的科学与工程任务，组织为可执行、可追踪、可核验的工作流？',
      steps: [
        ['01', '结构与输入', '从 ChemDraw 获取分子结构，并建立下游计算输入。', 'ChemDraw'],
        ['02', '参数与核对', '计算描述符并进行独立交叉核对。', 'RDKit / Mathematica'],
        ['03', '任务执行', '将结构和参数传递到计算程序，收集输出和状态。', 'xTB / Gaussian'],
        ['04', '结果整理', '汇总表格与产物，按实际任务的成功条件进行检查。', 'Reports / artifacts'],
      ],
      scope: '已描述的分子工作流示意，不代表所有软件适配器均已交付。',
      reading:
        '项目的价值不只是自动操作界面，而是让输入、参数、执行状态和产物之间形成可核验的联系；跨软件任务仍需要按实际案例验证。',
    },
    en: {
      label: 'ENGINEERING / CROSS-SOFTWARE AGENTS',
      question:
        'How can scientific and engineering tasks involving repeated software switching, format conversion and output checking become executable, traceable and verifiable workflows?',
      steps: [
        [
          '01',
          'Structure and input',
          'Extract molecular structures from ChemDraw and prepare downstream inputs.',
          'ChemDraw',
        ],
        [
          '02',
          'Parameters and checks',
          'Calculate descriptors and carry out independent cross-checks.',
          'RDKit / Mathematica',
        ],
        [
          '03',
          'Task execution',
          'Pass structures and parameters to computation programs; collect outputs and status.',
          'xTB / Gaussian',
        ],
        [
          '04',
          'Result organization',
          'Collect tables and artifacts and check them against task-specific acceptance conditions.',
          'Reports / artifacts',
        ],
      ],
      scope: 'Schematic of the described molecular workflow, not a claim that every software adapter has shipped.',
      reading:
        'The goal is not only automated interface operation, but traceable relationships among inputs, parameters, execution state and outputs. Cross-software capabilities require case-specific validation.',
    },
  },
} as const;
