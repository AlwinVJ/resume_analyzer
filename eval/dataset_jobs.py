"""10 job descriptions, the skills Groq would extract from them, and graded relevance labels.

Labels (per job, per resume key): 2 = strong fit, 1 = partial / adjacent fit, 0 = not a fit
(any resume not listed is 0). They were set by reading each resume against each job, the way
a recruiter would shortlist: matching role family and most required skills -> 2; related
role or about half the required skills or clearly too junior -> 1.

JD_SKILLS are hand-written stand-ins for the Groq job-description parse, so the evaluation
can run offline; `--skills live` uses the real Groq parse instead.
"""

JOBS = {
    "J01_senior_react": dict(
        title="Senior Frontend Engineer (React)",
        text="""Senior Frontend Engineer (React) — Pixelwise Commerce, Bengaluru (hybrid)

About us: Pixelwise builds storefront software used by 8,000 online merchants. We are a friendly team that ships every day and values ownership.

What you will do
- Build and own customer-facing features in React and TypeScript, from design to production.
- Shape our Next.js architecture and component library; review code and mentor engineers.
- Keep the product fast and accessible (Core Web Vitals, WCAG 2.1 AA).
- Write reliable tests with Jest, React Testing Library and Cypress.

What we are looking for
- 5+ years of frontend development, at least 3 with React and TypeScript.
- Strong CSS skills and experience with state management (Redux or React Query).
- Experience with Next.js and server-side rendering.

Nice to have: GraphQL, Storybook, design-system experience.

We offer health insurance, a learning budget and flexible hours.""",
        skills=dict(required=["React", "TypeScript", "Next.js", "CSS", "Redux", "Jest", "Cypress"],
                    preferred=["GraphQL", "Storybook"]),
        labels={"ananya": 2, "rahul": 2, "sneha": 1, "vikram": 1}),

    "J02_java_backend": dict(
        title="Backend Developer (Java / Spring Boot)",
        text="""Backend Developer — Java / Spring Boot — Finova Payments, Kochi

Finova processes card and UPI payments for 2,000 businesses. Join the platform team that keeps money moving.

Responsibilities
- Design and build microservices in Java and Spring Boot.
- Model data in PostgreSQL with Hibernate/JPA and design REST APIs.
- Build event-driven integrations with Kafka.
- Containerise services with Docker and deploy them to Kubernetes.
- Write unit and integration tests (JUnit, Testcontainers).

Requirements
- 4+ years of backend development with Java.
- Solid experience with Spring Boot, REST and relational databases.
- Understanding of distributed systems and messaging.

Good to have: Kafka, Kubernetes, experience in fintech.""",
        skills=dict(required=["Java", "Spring Boot", "Hibernate", "PostgreSQL", "REST API", "Microservices", "Docker"],
                    preferred=["Kafka", "Kubernetes", "JUnit"]),
        labels={"arjun": 2, "deepa": 2, "kevin": 1, "priyanka": 1, "sameer": 1}),

    "J03_data_engineer": dict(
        title="Data Engineer",
        text="""Data Engineer — Harvest Analytics (Remote, India)

We help agri-businesses forecast demand. Our data platform team builds the pipelines everything else depends on.

You will
- Build batch and streaming pipelines with Python, SQL and Apache Spark.
- Orchestrate workflows in Airflow and maintain our cloud data warehouse (Snowflake or Redshift).
- Model data for analytics and machine learning, with tests and documentation.
- Monitor data quality and cost.

You have
- 3+ years in data engineering.
- Strong Python and SQL; hands-on Spark and Airflow.
- Experience with a cloud platform (AWS preferred).

Bonus: dbt, Kafka, Delta Lake.""",
        skills=dict(required=["Python", "SQL", "Spark", "Airflow", "Snowflake", "AWS"],
                    preferred=["dbt", "Kafka", "Delta Lake", "Redshift"]),
        labels={"meera": 2, "nikhil": 2, "thomas": 1, "aisha": 1, "ravi": 1}),

    "J04_llm_engineer": dict(
        title="ML Engineer — LLM Applications",
        text="""ML Engineer — LLM Applications — Lexora AI, Chennai

Lexora builds AI assistants for legal and compliance teams. We are hiring an ML engineer to take our retrieval-augmented generation (RAG) systems to the next level.

What you will do
- Build RAG pipelines: chunking, embeddings, vector search, reranking and grounded generation.
- Fine-tune and evaluate open-source LLMs (LoRA) and measure faithfulness.
- Serve models and services in production with FastAPI and Docker.

What you need
- 3+ years in machine learning or NLP, with production experience.
- Python and PyTorch; Hugging Face Transformers.
- Experience with LangChain or LlamaIndex and vector databases (FAISS, pgvector, Pinecone).

Nice to have: AWS SageMaker, MLflow, LLM evaluation frameworks.""",
        skills=dict(required=["Python", "PyTorch", "Hugging Face Transformers", "RAG", "LangChain", "FAISS", "LLM"],
                    preferred=["FastAPI", "Docker", "MLflow", "AWS SageMaker", "LoRA"]),
        labels={"karthik": 2, "gautam": 1, "divya": 1, "lin": 1, "omar": 1, "ravi": 1}),

    "J05_devops_sre": dict(
        title="DevOps / Site Reliability Engineer",
        text="""DevOps / Site Reliability Engineer — CloudKart, Bengaluru

CloudKart runs a marketplace with 5 million monthly users. Our platform team keeps it fast and available.

Responsibilities
- Operate Kubernetes clusters and the CI/CD platform used by 60 services.
- Manage infrastructure as code with Terraform on AWS (or another major cloud).
- Build monitoring and alerting with Prometheus and Grafana; define SLOs.
- Take part in on-call and lead blameless postmortems.

Requirements
- 4+ years in DevOps, SRE or platform engineering.
- Strong Linux, Kubernetes, Docker and Terraform.
- Experience building CI/CD pipelines (GitHub Actions, Jenkins or similar).
- Scripting in Python, Go or Bash.

Nice to have: Helm, Argo CD, CKA certification.""",
        skills=dict(required=["Kubernetes", "Terraform", "AWS", "Docker", "Linux", "CI/CD", "Prometheus", "Grafana"],
                    preferred=["Helm", "Argo CD", "Python", "Go", "Bash"]),
        labels={"joseph": 2, "lakshmi": 2, "daniel": 1, "omar": 1, "suresh": 1, "hannah": 1}),

    "J06_fullstack_node": dict(
        title="Full Stack Developer (Node.js + React)",
        text="""Full Stack Developer (Node.js + React) — Tasklane, Pune

Tasklane is a project-management tool for construction companies. Small team, big ownership.

You will build features end to end: React front ends, Node.js APIs and the database underneath.

Must have
- 3+ years of full stack JavaScript/TypeScript development.
- React for the frontend; Node.js with Express or NestJS for APIs.
- PostgreSQL or MongoDB.
- REST API design and automated testing.

Nice to have: Next.js, Redis, Docker, AWS.""",
        skills=dict(required=["Node.js", "React", "TypeScript", "JavaScript", "Express", "PostgreSQL", "MongoDB", "REST API"],
                    preferred=["Next.js", "Redis", "Docker", "AWS", "NestJS"]),
        labels={"rahul": 2, "kevin": 2, "ananya": 1, "sneha": 1, "vikram": 1}),

    "J07_data_analyst": dict(
        title="Data Analyst",
        text="""Data Analyst — Healthwise Clinics, Kochi

Healthwise runs 40 clinics across Kerala. Our analytics team turns operational data into decisions.

Responsibilities
- Write SQL to answer business questions and build recurring reports.
- Build dashboards in Power BI or Tableau for operations and finance.
- Analyse experiments and trends with Excel and Python.
- Present findings clearly to non-technical stakeholders.

Requirements
- 2+ years as a data or business analyst.
- Strong SQL and Excel; Power BI or Tableau.
- Good statistics fundamentals.

Nice to have: Python (pandas), A/B testing, healthcare experience.""",
        skills=dict(required=["SQL", "Excel", "Power BI", "Tableau", "Statistics"],
                    preferred=["Python", "pandas", "A/B testing"]),
        labels={"aisha": 2, "ravi": 2, "meera": 1, "nikhil": 1, "thomas": 1}),

    "J08_accountant": dict(
        title="Accountant",
        text="""Accountant — Malabar Spices Exports, Kozhikode

We are a family-run exporter of spices with a growing finance team.

Responsibilities
- Maintain books of accounts in Tally and reconcile bank statements.
- Prepare and file GST returns and TDS; support income-tax filing.
- Prepare monthly and annual financial statements and support audits.
- Handle payroll and vendor payments.

Requirements
- B.Com or CA Inter with 3+ years of experience.
- Strong knowledge of GST, TDS and Tally; good MS Excel skills.""",
        skills=dict(required=["Tally", "GST", "TDS", "Financial statements", "Bank reconciliation", "Excel"],
                    preferred=["Payroll", "SAP FICO"]),
        labels={"anjali": 2}),

    "J09_qa_automation": dict(
        title="QA Automation Engineer",
        text="""QA Automation Engineer — Medibook, Kochi

Medibook is an appointment platform for hospitals. Quality matters: our users are patients.

What you will do
- Build and maintain UI test automation with Selenium (Java) or Cypress.
- Automate API tests with REST Assured or Postman.
- Run tests in CI (Jenkins or GitHub Actions) and report quality metrics.
- Work with developers on test strategy and performance testing.

Requirements
- 3+ years in test automation.
- Java or Python; Selenium WebDriver; TestNG or pytest.
- API testing experience.

Nice to have: JMeter, Cucumber/BDD, ISTQB.""",
        skills=dict(required=["Selenium", "Java", "TestNG", "REST Assured", "API testing", "Jenkins"],
                    preferred=["Cypress", "JMeter", "Cucumber", "Postman", "Python"]),
        labels={"fathima": 2, "deepa": 1}),

    "J10_cloud_security": dict(
        title="Cloud Security Engineer",
        text="""Cloud Security Engineer — Securenest Fintech, Kochi

Securenest provides lending infrastructure to banks. Security is our product.

Responsibilities
- Secure our AWS environment: IAM, network controls, encryption and logging.
- Run detection and response with our SIEM; investigate incidents.
- Embed security checks into Terraform and CI/CD pipelines.
- Support ISO 27001 and SOC 2 audits.

Requirements
- 4+ years in security or cloud engineering, with 2+ in cloud security.
- Deep knowledge of AWS security services (IAM, GuardDuty, Security Hub, KMS).
- Experience with a SIEM (Splunk or similar) and incident response.

Nice to have: AWS Security Specialty, policy as code (OPA), Python.""",
        skills=dict(required=["AWS", "IAM", "GuardDuty", "Security Hub", "KMS", "SIEM", "Splunk", "Incident response"],
                    preferred=["Terraform", "ISO 27001", "SOC 2", "OPA", "Python"]),
        labels={"hannah": 2, "lakshmi": 1, "joseph": 1, "suresh": 1}),
}
