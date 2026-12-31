import { Phrases } from '#shared/parser/phrases.js';

export const SKILLS: [string, Phrases][] = [
    ['Node.js', new Phrases(['node', 'node.js', 'nodejs'])],
    ['TypeScript', new Phrases(['typescript'])],
    ['JavaScript', new Phrases(['javascript'])],
    ['React Native', new Phrases(['react native'])],
    ['React', new Phrases(['react', 'react.js', 'reactjs'], {
        except: ['react native']
    })],
    ['Next.js', new Phrases(['next.js', 'nextjs'])],
    ['Vue', new Phrases(['vue', 'vue.js', 'vuejs'])],
    ['Angular', new Phrases(['angular'])],
    ['Svelte', new Phrases(['svelte*'])],
    ['NestJS', new Phrases(['nestjs', 'nest.js'])],
    ['Express', new Phrases(['express', 'express.js'], {
        except: ['express your', 'express interest', 'express consent']
    })],
    ['GraphQL', new Phrases(['graphql'])],
    ['Python', new Phrases(['python'])],
    ['Django', new Phrases(['django'])],
    ['Ruby on Rails', new Phrases(['ruby', 'rails'])],
    ['Go', new Phrases(['golang'], {
        asWritten: [
            'Go,', 'Go ,', 'Go/', 'Go /', 'Go)', 'Go )', 'Go and*', 'Go or*',
            'Go developer*', 'Go engineer*', 'Go Developer*', 'Go Engineer*'
        ]
    })],
    ['Java', new Phrases(['java'])],
    ['Kotlin', new Phrases(['kotlin'])],
    ['Swift', new Phrases(['swift', 'swiftui'])],
    ['C#/.NET', new Phrases(['c#', '.net', 'asp.net', 'dotnet'])],
    ['PHP', new Phrases(['php'])],
    ['Laravel', new Phrases(['laravel'])],
    ['Rust', new Phrases(['rust'])],
    ['Elixir', new Phrases(['elixir'])],
    ['Scala', new Phrases(['scala'])],
    ['C++', new Phrases(['c++*'])],
    ['PostgreSQL', new Phrases(['postgres', 'postgresql'])],
    ['MySQL', new Phrases(['mysql'])],
    ['SQL Server', new Phrases(['sql server', 'mssql', 't-sql'])],
    ['MongoDB', new Phrases(['mongo', 'mongodb'])],
    ['Redis', new Phrases(['redis'])],
    ['Elasticsearch', new Phrases(['elasticsearch', 'elastic search'])],
    ['Kafka', new Phrases(['kafka'])],
    ['RabbitMQ', new Phrases(['rabbitmq'])],
    ['AWS', new Phrases(['aws', 'amazon web services'])],
    ['GCP', new Phrases(['gcp', 'google cloud'])],
    ['Azure', new Phrases(['azure'])],
    ['Docker', new Phrases(['docker'])],
    ['Kubernetes', new Phrases(['kubernetes', 'k8s'])],
    ['Terraform', new Phrases(['terraform'])],
    ['Linux', new Phrases(['linux'])],
    ['iOS', new Phrases([], { asWritten: ['iOS'] })],
    ['Android', new Phrases(['android'])],
    ['Flutter', new Phrases(['flutter'])],
    ['Tailwind', new Phrases(['tailwind*'])],
    ['Solidity', new Phrases(['solidity'])],
    ['LLM', new Phrases([
        'llm', 'llms', 'generative ai', 'gen ai', 'genai'
    ])],
    ['SQL', new Phrases(['sql'], { except: ['sql server'] })]
];
