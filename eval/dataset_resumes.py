"""30 synthetic but realistic resumes for the retrieval evaluation.

All people, companies and colleges are fictional; emails use example.com and phone numbers
are placeholders. Formats deliberately vary (section names, date styles, length, where key
skills appear) because real resumes do.
"""

R = []  # filled below; each entry is one resume


def resume(**kw):
    R.append(kw)


# ============================== FRONTEND ==============================
resume(
    key="ananya", file="Ananya_Krishnan_Resume.pdf", template=0,
    name="Ananya Krishnan", headline="Senior Frontend Engineer",
    contact="Bengaluru, India · ananya.krishnan@example.com · +91 90000 00101 · github.com/ananya-k",
    summary="Frontend engineer with 7 years of experience building fast, accessible web applications in React "
            "and TypeScript. I lead design-system work, mentor engineers and care about performance budgets "
            "and WCAG compliance.",
    skills=["Languages: TypeScript, JavaScript (ES2022), HTML5, CSS3/Sass",
            "Frameworks: React 18, Next.js 14, Redux Toolkit, React Query, Tailwind CSS",
            "Testing: Jest, React Testing Library, Cypress, Storybook interaction tests",
            "Other: GraphQL (Apollo), Webpack, Vite, Web Vitals, WCAG 2.1, Figma"],
    experience=[
        dict(title="Senior Frontend Engineer", company="Pixelcraft Labs", where="Bengaluru",
             dates="Apr 2022 – Present", bullets=[
                 "Lead a team of 5 engineers building the merchant dashboard in React, TypeScript and Next.js (App Router).",
                 "Created the company design system (60+ components) with Storybook and automated accessibility checks; reduced UI bugs by 35%.",
                 "Cut Largest Contentful Paint from 4.1s to 1.8s through code splitting, image optimisation and server components.",
                 "Introduced Cypress end-to-end tests in CI and raised frontend test coverage from 40% to 82%."]),
        dict(title="Frontend Engineer", company="CartNest", where="Chennai",
             dates="Jul 2019 – Mar 2022", bullets=[
                 "Rebuilt the checkout flow in React and Redux, improving conversion by 6%.",
                 "Migrated 120k lines of JavaScript to TypeScript with zero production incidents.",
                 "Built a GraphQL client layer with Apollo and normalised caching."]),
        dict(title="UI Developer", company="Brightside Media", where="Chennai",
             dates="Jun 2018 – Jun 2019", bullets=[
                 "Developed responsive marketing sites with HTML, Sass and vanilla JavaScript."]),
    ],
    education=["B.Tech in Computer Science and Engineering — Coromandel Institute of Technology, Chennai, 2018"],
    certs=["Meta Front-End Developer Professional Certificate"],
)

resume(
    key="rahul", file="resume-rahul-verma.pdf", template=1,
    name="Rahul Verma", headline="Full Stack Developer (React / Node.js)",
    contact="Pune · rahul.verma@example.com · +91 90000 00102",
    summary="Full stack developer with 3.5 years of experience shipping React front ends and Node.js APIs for "
            "SaaS products.",
    skills=["React, TypeScript, JavaScript, Redux Toolkit, Next.js, Tailwind CSS",
            "Node.js, Express, NestJS, REST APIs, GraphQL",
            "MongoDB, PostgreSQL, Redis",
            "Jest, Playwright, Docker, GitHub Actions, AWS (EC2, S3)"],
    experience=[
        dict(title="Software Engineer II", company="Finlytics", where="Pune",
             dates="08/2023 – Present", bullets=[
                 "Own the React + TypeScript customer portal (Next.js) used by 40k small businesses.",
                 "Built Node.js/Express microservices for invoicing with PostgreSQL and Redis caching.",
                 "Added Playwright tests and GitHub Actions pipelines; deployments went from weekly to daily."]),
        dict(title="Software Engineer", company="QuickServe Technologies", where="Pune",
             dates="06/2022 – 07/2023", bullets=[
                 "Developed React components and REST endpoints in NestJS with MongoDB.",
                 "Implemented role-based access control across the admin dashboard."]),
    ],
    projects=["Expense splitter PWA — React, IndexedDB, offline sync (open source, 300 GitHub stars)."],
    education=["B.E. in Information Technology — Deccan Institute of Technology, Pune — 2022"],
)

resume(
    key="sneha", file="Sneha_Joseph_CV.pdf", template=2,
    name="Sneha Joseph", headline="Frontend Developer (Graduate)",
    contact="Kochi, Kerala · sneha.joseph@example.com · +91 90000 00103 · linkedin.com/in/sneha-joseph",
    summary="Computer science graduate (2025) who enjoys building clean, accessible interfaces. Completed a "
            "six-month React internship and several full-stack projects.",
    skills=["JavaScript, TypeScript (basic), HTML, CSS, React, Redux, Bootstrap",
            "Node.js and Express (projects), MySQL, Git, Figma"],
    experience=[
        dict(title="Frontend Developer Intern", company="Wavelength Software", where="Kochi",
             dates="Jan 2025 – Jun 2025", bullets=[
                 "Built reusable React components for an internal HR portal and wrote unit tests with Jest.",
                 "Fixed 40+ UI bugs and improved Lighthouse accessibility score from 71 to 94."]),
    ],
    projects=["Campus events app — React, Node.js, Express and MySQL; used by 1,200 students.",
              "Portfolio site — React and Tailwind CSS, deployed on Netlify."],
    education=["B.Tech in Computer Science — Malabar College of Engineering, Kozhikode (2021 – 2025), CGPA 8.4"],
)

resume(
    key="vikram", file="Vikram_Shetty_Angular_Developer.pdf", template=0,
    name="Vikram Shetty", headline="Angular Developer",
    contact="Mangaluru · vikram.shetty@example.com · +91 90000 00104",
    summary="Front-end developer with 5 years of experience building enterprise single-page applications with "
            "Angular, RxJS and TypeScript for banking and insurance clients.",
    skills=["Angular (8–17), TypeScript, RxJS, NgRx, Angular Material",
            "HTML5, SCSS, Bootstrap, Jasmine, Karma, Protractor",
            "Some React (personal projects), Java Spring REST integration, Azure DevOps"],
    experience=[
        dict(title="Senior Software Engineer", company="Assurio Systems", where="Mangaluru",
             dates="Feb 2021 – Present", bullets=[
                 "Lead developer for the Angular claims-processing portal used by 3,000 agents.",
                 "Designed state management with NgRx and reduced API calls by 30% using RxJS caching.",
                 "Mentored 3 juniors and introduced lint rules and Jasmine unit tests."]),
        dict(title="Software Engineer", company="Northbank Digital", where="Bengaluru",
             dates="Jul 2019 – Jan 2021", bullets=[
                 "Built Angular forms and dashboards for retail banking; integrated with Java Spring REST APIs."]),
    ],
    education=["B.E. Electronics and Communication — Tulu Nadu Institute of Engineering, 2019"],
)

resume(
    key="farah", file="Farah_Siddiqui_Portfolio_Resume.pdf", template=2,
    name="Farah Siddiqui", headline="Product (UI/UX) Designer",
    contact="Hyderabad · farah.siddiqui@example.com · behance.net/farahs",
    summary="Product designer with 4 years of experience in user research, interaction design and design "
            "systems for fintech and edtech apps. Comfortable prototyping in code (HTML/CSS) and working "
            "closely with React engineers.",
    skills=["Figma, FigJam, Adobe XD, Protopie, Maze", "User research, usability testing, journey mapping, wireframing",
            "Design systems, accessibility guidelines, HTML and CSS prototyping"],
    experience=[
        dict(title="Product Designer", company="Learnly", where="Hyderabad", dates="2022 – Present", bullets=[
            "Redesigned the course player; task completion rose 18% in usability tests.",
            "Maintain the Figma design system and hand off specs to the React team."]),
        dict(title="UI/UX Designer", company="PaySprint", where="Hyderabad", dates="2020 – 2022", bullets=[
            "Ran 40+ user interviews and designed onboarding flows for a UPI wallet."]),
    ],
    education=["Bachelor of Design (Interaction Design) — Deccan School of Design, 2020"],
)

# ============================== BACKEND ==============================
resume(
    key="arjun", file="Arjun_Nair_Resume_2026.pdf", template=0,
    name="Arjun Nair", headline="Lead Backend Engineer — Java / Spring",
    contact="Kochi, India · arjun.nair@example.com · +91 90000 00201",
    summary="Backend engineer with 8 years of experience designing high-throughput payment systems on the JVM. "
            "Strong in domain-driven design, distributed systems and production operations.",
    skills=["Java 17/21, Spring Boot, Spring Cloud, Hibernate/JPA", "PostgreSQL, Oracle, Redis",
            "Docker, Kubernetes, Jenkins, Grafana", "REST, gRPC, OpenAPI, JUnit 5, Testcontainers"],
    experience=[
        dict(title="Lead Backend Engineer", company="Ledgerline Payments", where="Kochi",
             dates="Mar 2021 – Present", bullets=[
                 "Lead a 7-person team owning the payments ledger: 40 Spring Boot microservices processing 2M transactions a day.",
                 "Designed the double-entry ledger model with PostgreSQL partitioning; reduced reconciliation time from hours to minutes.",
                 "Defined service boundaries using domain-driven design and introduced contract tests with Spring Cloud Contract.",
                 "Ran capacity planning and load tests with Gatling ahead of festive-season peaks (6x normal traffic).",
                 "Led incident reviews and built runbooks; reduced P1 incidents by 45% year over year.",
                 "Mentored 4 engineers to senior level and ran the backend hiring loop.",
                 "Replaced nightly batch settlement with an event-driven design on Apache Kafka (exactly-once processing with idempotent consumers)."]),
        dict(title="Senior Software Engineer", company="Orbit Logistics", where="Bengaluru",
             dates="Jun 2018 – Feb 2021", bullets=[
                 "Built shipment-tracking APIs in Java and Spring Boot with Hibernate and Oracle.",
                 "Containerised 25 services with Docker and moved them to Kubernetes.",
                 "Introduced Testcontainers-based integration tests, cutting regression escapes by half."]),
        dict(title="Software Engineer", company="Infocore Solutions", where="Thiruvananthapuram",
             dates="Jul 2016 – May 2018", bullets=[
                 "Developed Spring MVC applications and SOAP/REST integrations for insurance clients."]),
    ],
    education=["B.Tech in Computer Science — Western Ghats University, 2016"],
    certs=["Oracle Certified Professional: Java SE 17 Developer"],
)

resume(
    key="deepa", file="Deepa_Menon_Java_Developer.pdf", template=1,
    name="Deepa Menon", headline="Java Developer",
    contact="Thiruvananthapuram · deepa.menon@example.com · +91 90000 00202",
    summary="Java developer with 4 years of experience building REST services with Spring Boot and MySQL, "
            "deployed on AWS.",
    skills=["Java 11/17, Spring Boot, Spring MVC, Spring Security, JPA", "MySQL, PostgreSQL",
            "Maven, Jenkins, Git, JUnit, Mockito", "AWS (EC2, RDS, S3), Docker basics"],
    experience=[
        dict(title="Software Developer", company="MedSure Health", where="Thiruvananthapuram",
             dates="Sept 2022 – Present", bullets=[
                 "Build Spring Boot REST APIs for claims and patient records (HIPAA-style audit logging).",
                 "Secured endpoints with Spring Security and JWT; wrote JUnit and Mockito tests (85% coverage).",
                 "Automated builds and deployments to AWS with Jenkins pipelines."]),
        dict(title="Associate Software Engineer", company="TechNova Services", where="Kochi",
             dates="Aug 2021 – Aug 2022", bullets=[
                 "Maintained Spring MVC modules and optimised MySQL queries, halving report generation time."]),
    ],
    education=["MCA — Kerala School of Computer Applications, 2021", "BCA — St. Alberts College, 2019"],
)

resume(
    key="kevin", file="Kevin_DSouza_Backend.pdf", template=2,
    name="Kevin D'Souza", headline="Backend Engineer (Node.js)",
    contact="Goa · kevin.dsouza@example.com · +91 90000 00203",
    summary="Backend engineer with 5 years of experience in Node.js and TypeScript, building APIs, background "
            "workers and real-time features. Comfortable across the stack with React when needed.",
    skills=["Node.js, TypeScript, NestJS, Express, Fastify", "PostgreSQL, Redis, RabbitMQ, Prisma",
            "React, Next.js (admin tools)", "Docker, AWS (ECS, Lambda, SQS), Terraform basics"],
    experience=[
        dict(title="Senior Backend Engineer", company="TripTide", where="Remote", dates="Jan 2023 – Present",
             bullets=["Designed booking APIs in NestJS and PostgreSQL serving 300 requests/second.",
                      "Built RabbitMQ workers for payments and notifications with retries and dead-letter queues.",
                      "Built internal admin tools in React and Next.js."]),
        dict(title="Backend Engineer", company="Shopwave", where="Goa", dates="Jun 2021 – Dec 2022",
             bullets=["Developed Express REST APIs and WebSocket order tracking; moved services to AWS ECS."]),
    ],
    education=["B.E. Computer Engineering — Konkan Institute of Technology, 2021"],
)

resume(
    key="priyanka", file="Priyanka_Sharma_DotNet.pdf", template=0,
    name="Priyanka Sharma", headline=".NET Backend Developer",
    contact="Noida · priyanka.sharma@example.com · +91 90000 00204",
    summary="Backend developer with 6 years of experience in C# and ASP.NET Core building microservices on Azure.",
    skills=["C#, .NET 8, ASP.NET Core Web API, Entity Framework Core", "SQL Server, Azure SQL, Cosmos DB",
            "Azure Functions, Service Bus, AKS, Azure DevOps", "xUnit, SpecFlow, Docker"],
    experience=[
        dict(title="Senior .NET Developer", company="Govtrack Solutions", where="Noida", dates="2021 – Present",
             bullets=["Split a monolith into 12 ASP.NET Core microservices on Azure Kubernetes Service.",
                      "Event-driven integration with Azure Service Bus; Entity Framework Core with SQL Server."]),
        dict(title=".NET Developer", company="Cloudlane IT", where="Gurugram", dates="2019 – 2021",
             bullets=["Built Web APIs and background jobs in C# for logistics clients."]),
    ],
    education=["B.Tech in Information Technology — Yamuna Institute of Technology, 2019"],
)

resume(
    key="sameer", file="Sameer_Khan_Android.pdf", template=1,
    name="Sameer Khan", headline="Android Developer",
    contact="Mumbai · sameer.khan@example.com · +91 90000 00205",
    summary="Android developer with 4 years of experience building consumer apps in Java and Kotlin.",
    skills=["Java, Kotlin, Android SDK, Jetpack Compose, MVVM", "Retrofit, Room, Coroutines, Dagger/Hilt",
            "Firebase, Play Console, Gradle, JUnit, Espresso"],
    experience=[
        dict(title="Android Engineer", company="Fitloop", where="Mumbai", dates="May 2022 – Present", bullets=[
            "Rewrote the workout tracker in Kotlin and Jetpack Compose; crash-free sessions rose to 99.7%.",
            "Integrated REST APIs with Retrofit and offline storage with Room."]),
        dict(title="Junior Android Developer", company="AppForge Studio", where="Mumbai",
             dates="Jun 2020 – Apr 2022", bullets=[
                 "Built Java Android apps for retail clients; added push notifications with Firebase."]),
    ],
    education=["B.Sc. Computer Science — Konkan University, 2020"],
)

# ============================== DATA ==============================
resume(
    key="meera", file="Meera_Thomas_Data_Engineer.pdf", template=0,
    name="Meera Thomas", headline="Senior Data Engineer",
    contact="Chennai · meera.thomas@example.com · +91 90000 00301",
    summary="Data engineer with 6 years of experience building batch and streaming pipelines on AWS for "
            "analytics and ML teams.",
    skills=["Python, SQL, Scala", "Apache Spark, Airflow, Kafka, Delta Lake, dbt",
            "AWS (EMR, Glue, S3, Redshift, Athena), Snowflake", "Docker, Terraform, Great Expectations"],
    experience=[
        dict(title="Senior Data Engineer", company="Streamwise Analytics", where="Chennai",
             dates="Jan 2022 – Present", bullets=[
                 "Own the lakehouse (Delta Lake on S3) ingesting 4 TB/day from Kafka with Spark Structured Streaming.",
                 "Orchestrate 300+ Airflow DAGs; introduced data contracts and Great Expectations checks.",
                 "Cut EMR costs 38% by right-sizing clusters and moving cold jobs to Athena."]),
        dict(title="Data Engineer", company="Quantiva", where="Chennai", dates="Jul 2019 – Dec 2021", bullets=[
            "Built PySpark ETL from PostgreSQL and APIs into Redshift; modelled marts with dbt.",
            "Wrote SQL for finance reporting and supported analysts with Python tooling."]),
        dict(title="Data Analyst Intern", company="Quantiva", where="Chennai", dates="Jan 2019 – Jun 2019",
             bullets=["Automated Excel reports with Python and SQL."]),
    ],
    education=["M.Tech in Data Science — Coromandel Institute of Technology, 2019",
               "B.Tech in Information Technology — Coromandel Institute of Technology, 2017"],
)

resume(
    key="nikhil", file="Nikhil_Bansal_Analytics_Engineer.pdf", template=2,
    name="Nikhil Bansal", headline="Analytics Engineer",
    contact="Gurugram · nikhil.bansal@example.com · +91 90000 00302",
    summary="Analytics engineer with 3 years of experience turning raw data into reliable models with dbt, "
            "Snowflake and Airflow; some PySpark on Databricks.",
    skills=["SQL (advanced), Python, dbt, Snowflake, Airflow", "PySpark on Databricks, Fivetran, Looker",
            "Git, CI for dbt, data quality testing"],
    experience=[
        dict(title="Analytics Engineer", company="Grocerly", where="Gurugram", dates="Mar 2023 – Present",
             bullets=["Built 150 dbt models in Snowflake powering company KPIs; added tests and documentation.",
                      "Wrote PySpark jobs on Databricks to process clickstream events.",
                      "Scheduled pipelines with Airflow and Fivetran."]),
        dict(title="Data Analyst", company="Grocerly", where="Gurugram", dates="Jul 2022 – Feb 2023",
             bullets=["Built Looker dashboards and SQL analyses for the supply team."]),
    ],
    education=["B.Tech Mechanical Engineering — Aravalli Institute of Technology, 2022"],
)

resume(
    key="aisha", file="Aisha_Rahman_Data_Analyst.pdf", template=1,
    name="Aisha Rahman", headline="Data Analyst",
    contact="Kozhikode · aisha.rahman@example.com · +91 90000 00303",
    summary="Data analyst with 4 years of experience in SQL, Power BI and Python, helping retail and "
            "healthcare teams make decisions with data.",
    skills=["SQL (PostgreSQL, SQL Server), Excel (Power Query, pivot tables)", "Power BI, Tableau, DAX",
            "Python (pandas, matplotlib), statistics, A/B testing"],
    experience=[
        dict(title="Data Analyst", company="CareFirst Hospitals", where="Kozhikode", dates="Apr 2022 – Present",
             bullets=["Built Power BI dashboards on bed occupancy and patient flow used by 14 hospitals.",
                      "Wrote SQL pipelines feeding monthly KPI reports; automated Excel reports with Python."]),
        dict(title="Junior Data Analyst", company="RetailMax", where="Kochi", dates="Jan 2021 – Mar 2022",
             bullets=["Analysed sales and promotions with SQL and Tableau; ran A/B tests on coupons."]),
    ],
    education=["M.Sc. Statistics — Malabar University, 2020"],
)

resume(
    key="thomas", file="Thomas_George_ETL.pdf", template=0,
    name="Thomas George", headline="ETL / Data Warehouse Developer",
    contact="Kochi · thomas.george@example.com · +91 90000 00304",
    summary="ETL developer with 9 years of experience in Informatica PowerCenter, Oracle PL/SQL and SSIS for "
            "banking data warehouses.",
    skills=["Informatica PowerCenter, SSIS, Oracle PL/SQL, SQL Server", "Unix shell scripting, Control-M",
            "Data warehousing (Kimball), dimensional modelling"],
    experience=[
        dict(title="Senior ETL Developer", company="Southern Federal Bank", where="Kochi", dates="2019 – Present",
             bullets=["Maintain 400 Informatica workflows loading the enterprise data warehouse.",
                      "Tuned PL/SQL procedures; cut nightly batch time from 7 to 4 hours."]),
        dict(title="ETL Developer", company="Infocore Solutions", where="Thiruvananthapuram", dates="2016 – 2019",
             bullets=["Built SSIS packages and star schemas for insurance reporting."]),
    ],
    education=["B.Tech Computer Science — Western Ghats University, 2016"],
)

resume(
    key="ravi", file="Ravi_Prakash_Data_Scientist.pdf", template=2,
    name="Ravi Prakash", headline="Data Scientist",
    contact="Hyderabad · ravi.prakash@example.com · +91 90000 00305",
    summary="Data scientist with 4 years of experience in statistical modelling, experimentation and "
            "machine learning for e-commerce.",
    skills=["Python, SQL, scikit-learn, XGBoost, statsmodels", "A/B testing, causal inference, forecasting",
            "Tableau, Power BI, Excel", "Some NLP with spaCy and Hugging Face transformers"],
    experience=[
        dict(title="Data Scientist", company="Bazaarly", where="Hyderabad", dates="Aug 2022 – Present",
             bullets=["Built demand-forecasting models (XGBoost) that reduced stock-outs by 12%.",
                      "Designed and analysed 30+ A/B tests; built a Tableau experimentation dashboard.",
                      "Classified customer reviews with a fine-tuned transformer model."]),
        dict(title="Data Analyst", company="Bazaarly", where="Hyderabad", dates="Jul 2021 – Jul 2022",
             bullets=["SQL analyses and Power BI reports for marketing."]),
    ],
    education=["B.Tech Electrical Engineering — Godavari Institute of Technology, 2021"],
)

# ============================== ML / AI ==============================
resume(
    key="karthik", file="Karthik_Subramanian_ML.pdf", template=0,
    name="Karthik Subramanian", headline="NLP / LLM Engineer",
    contact="Chennai · karthik.s@example.com · +91 90000 00401 · github.com/karthik-nlp",
    summary="Machine learning engineer with 4 years of experience in NLP, now focused on LLM applications: "
            "retrieval-augmented generation, evaluation and fine-tuning.",
    skills=["Python, PyTorch, Hugging Face Transformers, PEFT/LoRA",
            "LangChain, LlamaIndex, RAG, FAISS, pgvector, Elasticsearch",
            "FastAPI, Docker, AWS SageMaker, MLflow", "LLM evaluation (RAGAS), prompt engineering"],
    experience=[
        dict(title="ML Engineer — LLM Platform", company="Contexta AI", where="Chennai",
             dates="Feb 2024 – Present", bullets=[
                 "Built a RAG assistant over 2M support documents with hybrid retrieval (BM25 + embeddings) and a cross-encoder reranker.",
                 "Fine-tuned a 7B model with LoRA for ticket summarisation; cut handling time by 22%.",
                 "Set up offline evaluation (faithfulness, answer relevance) and served models behind FastAPI."]),
        dict(title="NLP Engineer", company="Vernacular Labs", where="Chennai", dates="Jun 2022 – Jan 2024",
             bullets=["Trained BERT-based intent classifiers and named-entity models in PyTorch.",
                      "Deployed models on SageMaker with MLflow tracking."]),
    ],
    education=["M.Tech Computer Science (AI) — Coromandel Institute of Technology, 2022"],
)

resume(
    key="lin", file="Lin_Wei_Computer_Vision.pdf", template=1,
    name="Lin Wei", headline="Computer Vision Engineer",
    contact="Singapore · lin.wei@example.com · +65 9000 0402",
    summary="Computer vision engineer with 5 years of experience building detection and tracking models for "
            "retail and manufacturing, deployed on edge devices.",
    skills=["Python, C++, PyTorch, OpenCV", "YOLO, Detectron2, ONNX, TensorRT, NVIDIA Jetson",
            "Docker, MLflow, label tooling (CVAT)"],
    experience=[
        dict(title="Senior CV Engineer", company="Shelfsight", where="Singapore", dates="2022 – Present",
             bullets=["Built shelf-monitoring detection (YOLOv8) running at 30 FPS on Jetson Orin with TensorRT.",
                      "Led data labelling strategy and active learning; mAP improved from 0.71 to 0.86."]),
        dict(title="CV Engineer", company="Fabrisense", where="Singapore", dates="2020 – 2022",
             bullets=["Defect detection for textile lines with PyTorch and OpenCV."]),
    ],
    education=["B.Eng. Computer Engineering — Straits Technological University, 2020"],
)

resume(
    key="omar", file="Omar_Haddad_MLOps.pdf", template=2,
    name="Omar Haddad", headline="MLOps Engineer",
    contact="Dubai · omar.haddad@example.com · +971 50 000 0403",
    summary="MLOps engineer with 4 years of experience building platforms that take models from notebook "
            "to production reliably.",
    skills=["Kubernetes, Kubeflow, MLflow, Docker, Terraform", "AWS SageMaker, EKS, S3, CI/CD (GitHub Actions, Argo CD)",
            "Python, Bash, Prometheus, Grafana, feature stores (Feast)"],
    experience=[
        dict(title="MLOps Engineer", company="Desert Insights", where="Dubai", dates="Mar 2022 – Present",
             bullets=["Built the model platform on EKS with Kubeflow Pipelines and MLflow registry for 20 data scientists.",
                      "GitOps deployments with Argo CD; model monitoring with Prometheus and Grafana.",
                      "Infrastructure as code with Terraform; cut model release time from 3 weeks to 2 days."]),
        dict(title="DevOps Engineer", company="Gulfnet Systems", where="Dubai", dates="Jan 2021 – Feb 2022",
             bullets=["Maintained Jenkins pipelines and Docker images for Java and Python services."]),
    ],
    education=["B.Sc. Computer Science — Emirates Technical University, 2020"],
)

resume(
    key="divya", file="Divya_Iyer_PhD_CV.pdf", template=0,
    name="Divya Iyer", headline="NLP Researcher (PhD)",
    contact="Bengaluru · divya.iyer@example.com · scholar profile available",
    summary="PhD researcher in natural language processing focusing on low-resource Indian languages. "
            "Published at ACL and EMNLP. Looking to move into an applied research or ML engineering role.",
    skills=["Python, PyTorch, Hugging Face Transformers, fairseq", "Multilingual BERT, machine translation, tokenisation",
            "LaTeX, experiment tracking with Weights & Biases"],
    experience=[
        dict(title="Doctoral Researcher", company="Indian Institute of Language Technology", where="Bengaluru",
             dates="2021 – Present", bullets=[
                 "Thesis: cross-lingual transfer for Malayalam and Kannada with multilingual transformers.",
                 "Released two open datasets (40k sentence pairs) and a benchmark used by 3 labs.",
                 "Teaching assistant for Deep Learning for NLP (120 students)."]),
        dict(title="Research Intern", company="Vernacular Labs", where="Chennai", dates="May 2020 – Aug 2020",
             bullets=["Built a transliteration model with sequence-to-sequence networks."]),
    ],
    education=["Ph.D. in Computer Science (NLP), expected 2026 — Indian Institute of Language Technology",
               "M.Tech Computer Science — Coromandel Institute of Technology, 2021"],
)

resume(
    key="gautam", file="Gautam_Pillai_AI_Developer.pdf", template=1,
    name="Gautam Pillai", headline="AI Application Developer",
    contact="Kochi · gautam.pillai@example.com · +91 90000 00405",
    summary="Developer with 1.5 years of experience building LLM-powered chatbots and RAG prototypes with "
            "LangChain and the OpenAI API.",
    skills=["Python, LangChain, OpenAI API, Groq API, Chroma, FAISS", "FastAPI, Streamlit, Docker",
            "Prompt engineering, embeddings, basic PyTorch"],
    experience=[
        dict(title="AI Developer", company="Backwater Digital", where="Kochi", dates="Jun 2025 – Present",
             bullets=["Built a document Q&A bot for a law firm using LangChain, Chroma and GPT-4o-mini.",
                      "Wrapped prototypes in FastAPI and Streamlit and deployed them with Docker."]),
        dict(title="Python Developer Intern", company="Backwater Digital", where="Kochi",
             dates="Jan 2025 – May 2025", bullets=["Wrote data-cleaning scripts and REST integrations in Python."]),
    ],
    projects=["Resume screener using sentence embeddings and FAISS (college project)."],
    education=["B.Tech Computer Science — Malabar College of Engineering, 2024"],
)

# ============================== DEVOPS / CLOUD ==============================
resume(
    key="joseph", file="Joseph_Mathew_SRE.pdf", template=0,
    name="Joseph Mathew", headline="Site Reliability Engineer",
    contact="Bengaluru · joseph.mathew@example.com · +91 90000 00501",
    summary="SRE with 6 years of experience running Kubernetes platforms on AWS. I automate everything with "
            "Terraform and care about SLOs, observability and calm incident response.",
    skills=["Kubernetes (EKS), Helm, Argo CD, Docker", "Terraform, Ansible, AWS (EC2, VPC, IAM, RDS, Route 53)",
            "Prometheus, Grafana, Loki, PagerDuty", "GitHub Actions, Jenkins, Python, Go, Bash, Linux"],
    experience=[
        dict(title="Senior SRE", company="NimbusCloud", where="Bengaluru", dates="Jan 2022 – Present", bullets=[
            "Run 14 EKS clusters (2,000 nodes) with Terraform and Argo CD; 99.95% availability over 2 years.",
            "Defined SLOs and Prometheus alerting; reduced alert noise by 60%.",
            "Built GitHub Actions CI/CD templates used by 90 services."]),
        dict(title="DevOps Engineer", company="Orbit Logistics", where="Bengaluru", dates="Jul 2019 – Dec 2021",
             bullets=["Migrated VMs to Kubernetes; wrote Ansible roles and Jenkins pipelines.",
                      "On-call for production; led 30+ incident postmortems."]),
        dict(title="System Engineer", company="Infocore Solutions", where="Kochi", dates="Jul 2018 – Jun 2019",
             bullets=["Linux administration and Bash automation."]),
    ],
    education=["B.Tech Computer Science — Western Ghats University, 2018"],
    certs=["Certified Kubernetes Administrator (CKA)", "HashiCorp Certified: Terraform Associate"],
)

resume(
    key="lakshmi", file="Lakshmi_Rao_Cloud_Engineer.pdf", template=1,
    name="Lakshmi Rao", headline="AWS Cloud Engineer",
    contact="Hyderabad · lakshmi.rao@example.com · +91 90000 00502",
    summary="Cloud engineer with 4 years of experience designing and automating AWS infrastructure.",
    skills=["AWS: EC2, VPC, Lambda, ECS, EKS, CloudFormation, CloudWatch, IAM", "Terraform, Jenkins, GitLab CI",
            "Docker, Kubernetes basics, Python, Bash, Linux"],
    experience=[
        dict(title="Cloud Engineer", company="Vantage Cloud Partners", where="Hyderabad",
             dates="June 2022 - Present", bullets=[
                 "Delivered 20+ AWS landing zones with Terraform and CloudFormation for enterprise clients.",
                 "Built CI/CD pipelines in GitLab CI and Jenkins; containerised apps on ECS and EKS.",
                 "Set up CloudWatch dashboards and alarms; tightened IAM policies with least privilege."]),
        dict(title="Associate Cloud Engineer", company="Vantage Cloud Partners", where="Hyderabad",
             dates="July 2021 - May 2022", bullets=["Automated EC2 patching and backups with Lambda and Python."]),
    ],
    education=["B.Tech Electronics — Godavari Institute of Technology, 2021"],
    certs=["AWS Certified Solutions Architect – Associate"],
)

resume(
    key="daniel", file="Daniel_Fernandes_Azure_DevOps.pdf", template=2,
    name="Daniel Fernandes", headline="Azure DevOps Engineer",
    contact="Mumbai · daniel.fernandes@example.com · +91 90000 00503",
    summary="DevOps engineer with 5 years of experience on Microsoft Azure: pipelines, infrastructure as code "
            "and Kubernetes (AKS).",
    skills=["Azure DevOps Pipelines, GitHub Actions", "Azure (AKS, App Service, Key Vault, Monitor), Bicep, ARM",
            "Kubernetes, Helm, Docker", "PowerShell, Bash, Linux, Windows Server"],
    experience=[
        dict(title="DevOps Engineer", company="Insurely", where="Mumbai", dates="2021 – Present", bullets=[
            "Migrated 30 .NET services to AKS with Helm charts and Azure DevOps release pipelines.",
            "Wrote Bicep modules for networking and Key Vault; enforced policies with Azure Policy."]),
        dict(title="Build & Release Engineer", company="Cloudlane IT", where="Mumbai", dates="2019 – 2021",
             bullets=["Maintained TFS/Azure DevOps builds and PowerShell deployment scripts."]),
    ],
    education=["B.E. Computer Engineering — Konkan Institute of Technology, 2019"],
    certs=["Microsoft Certified: DevOps Engineer Expert (AZ-400)"],
)

resume(
    key="suresh", file="Suresh_Kumar_SysAdmin.pdf", template=0,
    name="Suresh Kumar", headline="Senior System & Network Administrator",
    contact="Coimbatore · suresh.kumar@example.com · +91 90000 00504",
    summary="System administrator with 10 years of experience running Linux and Windows servers, VMware and "
            "enterprise networks for manufacturing plants.",
    skills=["Linux (RHEL, Ubuntu), Windows Server, Active Directory", "VMware vSphere, Cisco switching, Fortinet firewalls",
            "Bash, PowerShell, Nagios, Zabbix, backups (Veeam)"],
    experience=[
        dict(title="Senior System Administrator", company="Kovai Textiles Group", where="Coimbatore",
             dates="2018 – Present", bullets=["Manage 150 servers and VMware clusters across 4 plants.",
                                              "Configured Fortinet firewalls and site-to-site VPNs; monitoring with Zabbix."]),
        dict(title="System Administrator", company="Nilgiri Networks", where="Coimbatore", dates="2015 – 2018",
             bullets=["Linux administration, Active Directory and Cisco switch configuration."]),
    ],
    education=["Diploma in Computer Engineering — Kovai Polytechnic College, 2014"],
    certs=["RHCSA", "CCNA"],
)

resume(
    key="hannah", file="Hannah_Joseph_Cloud_Security.pdf", template=1,
    name="Hannah Joseph", headline="Cloud Security Engineer",
    contact="Kochi · hannah.joseph@example.com · +91 90000 00505",
    summary="Security engineer with 5 years of experience securing AWS environments: identity, detection, "
            "compliance and secure infrastructure as code.",
    skills=["AWS IAM, GuardDuty, Security Hub, KMS, CloudTrail, Config", "Splunk SIEM, incident response, threat modelling",
            "Terraform with policy as code (OPA, Checkov)", "ISO 27001, SOC 2, CIS benchmarks, Python"],
    experience=[
        dict(title="Cloud Security Engineer", company="Ledgerline Payments", where="Kochi",
             dates="Mar 2022 – Present", bullets=[
                 "Own AWS security across 60 accounts: SCPs, IAM Identity Center, GuardDuty and Security Hub.",
                 "Built detections in Splunk and led response for 25 security incidents.",
                 "Added Checkov and OPA checks to Terraform pipelines; led the SOC 2 Type II audit."]),
        dict(title="Security Analyst", company="SecureMinds", where="Kochi", dates="Jun 2021 – Feb 2022",
             bullets=["Monitored SIEM alerts, ran vulnerability scans and phishing simulations."]),
    ],
    education=["B.Tech Computer Science — Western Ghats University, 2021"],
    certs=["AWS Certified Security – Specialty", "CompTIA Security+"],
)

# ============================== OTHER ROLES ==============================
resume(
    key="anjali", file="Anjali_Pillai_Accountant.pdf", template=2,
    name="Anjali Pillai", headline="Accountant (CA Inter)",
    contact="Thrissur · anjali.pillai@example.com · +91 90000 00601",
    summary="Accountant with 5 years of experience in GST compliance, TDS, bookkeeping and preparing "
            "financial statements for SMEs.",
    skills=["Tally Prime / Tally ERP 9, Zoho Books, SAP FICO (basic)", "GST returns (GSTR-1, 3B, 9), TDS, income tax filing",
            "Financial statements, bank reconciliation, MS Excel (VLOOKUP, pivot tables)"],
    experience=[
        dict(title="Senior Accountant", company="Varghese & Associates (Chartered Accountants)", where="Thrissur",
             dates="2022 – Present", bullets=["Handle books, GST and TDS for 30 SME clients; prepare annual financial statements.",
                                              "Coordinate statutory audits and reconcile ledgers monthly."]),
        dict(title="Accounts Executive", company="Thrissur Traders", where="Thrissur", dates="2020 – 2022",
             bullets=["Maintained Tally books, payroll and vendor payments."]),
    ],
    education=["CA Intermediate — Institute of Chartered Accountants of India", "B.Com — St. Thomas College, 2020"],
)

resume(
    key="rohan", file="Rohan_Desai_Marketing.pdf", template=0,
    name="Rohan Desai", headline="Digital Marketing Manager",
    contact="Ahmedabad · rohan.desai@example.com · +91 90000 00602",
    summary="Performance marketer with 4 years of experience in SEO, paid search and marketing analytics "
            "for D2C brands.",
    skills=["SEO, Google Ads, Meta Ads, email marketing (HubSpot)", "Google Analytics 4, Looker Studio, Excel",
            "Content strategy, conversion-rate optimisation"],
    experience=[
        dict(title="Digital Marketing Manager", company="Brewbox", where="Ahmedabad", dates="2023 – Present",
             bullets=["Grew organic traffic 3x and cut cost per acquisition by 28% across Google and Meta Ads."]),
        dict(title="SEO Specialist", company="Clickwise Agency", where="Ahmedabad", dates="2021 – 2023",
             bullets=["Ran technical SEO audits and content plans for 15 clients."]),
    ],
    education=["MBA (Marketing) — Sabarmati Institute of Management, 2021"],
)

resume(
    key="kavya", file="Kavya_Reddy_Technical_Recruiter.pdf", template=1,
    name="Kavya Reddy", headline="Technical Recruiter",
    contact="Bengaluru · kavya.reddy@example.com · +91 90000 00603",
    summary="Technical recruiter with 5 years of experience hiring engineers for product companies. I speak "
            "the language of engineering teams and know the tech stacks I hire for.",
    skills=["Technical sourcing (LinkedIn Recruiter, GitHub, Stack Overflow)", "Stakeholder management, offer negotiation, employer branding",
            "Familiar with: React, TypeScript, Java, Spring Boot, Python, Spark, Kubernetes, AWS, Terraform, machine learning"],
    experience=[
        dict(title="Senior Technical Recruiter", company="Pixelcraft Labs", where="Bengaluru", dates="2022 – Present",
             bullets=["Hired 45 engineers including React/TypeScript frontend developers, Java Spring Boot backend engineers and Kubernetes SREs.",
                      "Partnered with engineering managers to design structured interviews for data engineers (Spark, Airflow) and ML engineers."]),
        dict(title="Recruiter", company="TalentBridge Consulting", where="Bengaluru", dates="2020 – 2022",
             bullets=["Sourced Python and AWS developers for IT services clients; managed 20 open roles."]),
    ],
    education=["BBA (Human Resources) — Deccan College of Management, 2020"],
)

resume(
    key="abhishek", file="Abhishek_Nair_Mechanical.pdf", template=2,
    name="Abhishek Nair", headline="Mechanical Design Engineer",
    contact="Pune · abhishek.nair@example.com · +91 90000 00604",
    summary="Mechanical design engineer with 6 years of experience in automotive components, from CAD to "
            "validation.",
    skills=["AutoCAD, SolidWorks, CATIA, ANSYS (FEA)", "GD&T, DFMEA, tolerance stack-up",
            "Python scripting for design automation (basic)"],
    experience=[
        dict(title="Design Engineer", company="Sahyadri Auto Components", where="Pune", dates="2021 – Present",
             bullets=["Designed brake-system brackets in SolidWorks and validated them with ANSYS FEA.",
                      "Wrote small Python scripts to automate drawing checks."]),
        dict(title="Graduate Engineer Trainee", company="Deccan Forgings", where="Pune", dates="2019 – 2021",
             bullets=["Created AutoCAD drawings and supported production trials."]),
    ],
    education=["B.E. Mechanical Engineering — Deccan Institute of Technology, 2019"],
)

resume(
    key="fathima", file="Fathima_Rasheed_QA_Automation.pdf", template=0,
    name="Fathima Rasheed", headline="QA Automation Engineer",
    contact="Kochi · fathima.rasheed@example.com · +91 90000 00605",
    summary="QA automation engineer with 4 years of experience building UI and API test frameworks in Java "
            "and integrating them into CI.",
    skills=["Selenium WebDriver, TestNG, Cucumber (BDD), Cypress", "REST Assured, Postman, JMeter",
            "Java, Python (pytest), SQL", "Jenkins, GitHub Actions, Allure reports, Jira"],
    experience=[
        dict(title="QA Automation Engineer", company="Ledgerline Payments", where="Kochi",
             dates="Apr 2022 – Present", bullets=[
                 "Built a Selenium + TestNG framework in Java covering 600 regression cases; run nightly in Jenkins.",
                 "Automated API tests with REST Assured and contract checks; cut regression time from 3 days to 4 hours.",
                 "Performance tests with JMeter before releases."]),
        dict(title="Software Tester", company="TechNova Services", where="Kochi", dates="Jul 2021 – Mar 2022",
             bullets=["Manual and exploratory testing; wrote test cases in Jira/Xray."]),
    ],
    education=["B.Tech Information Technology — Malabar College of Engineering, 2021"],
    certs=["ISTQB Certified Tester Foundation Level"],
)
