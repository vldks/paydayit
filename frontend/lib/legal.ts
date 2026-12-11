import type { Language } from './dictionaries';

export type LegalDocKey = 'terms' | 'privacy';

export interface LegalSection {
    heading: string;
    body: string[];
}

export interface LegalDocument {
    title: string;
    updatedAt: string;
    intro: string;
    sections: LegalSection[];
}

export const LEGAL_DOCUMENTS: Record<Language, Record<LegalDocKey, LegalDocument>> = {
    ru: {
        terms: {
            title: 'Условия использования PayDayIT',
            updatedAt: 'Редакция от 10.12.2026',
            intro: 'Настоящие Условия использования регулируют порядок доступа и работы с сервисом PayDayIT (Telegram Mini App, Telegram-бот, REST API и MCP-интерфейс). Начиная использование сервиса, вы соглашаетесь с условиями данного документа.',
            sections: [
                {
                    heading: '1. Описание сервиса',
                    body: [
                        'PayDayIT — информационный инструмент для учёта сроков оплаты серверов, доменов, SSL-сертификатов, хостинга, VPN, AI-инструментов и SaaS-подписок.',
                        'Сервис позволяет вести список активов, просматривать календарь продлений, рассчитывать ориентировочную стоимость в выбранной валюте, проверять даты окончания доменов через публичные протоколы RDAP/WHOIS, получать напоминания в Telegram и подключать сторонних ИИ-агентов через персональные API-токены.',
                    ],
                },
                {
                    heading: '2. Аккаунт и токены доступа',
                    body: [
                        'Авторизация в PayDayIT выполняется через учётную запись Telegram. Вы самостоятельно несёте ответственность за сохранность доступа к своему аккаунту Telegram и созданным персональным API-токенам.',
                        'При компрометации API-токена необходимо незамедлительно отозвать его в разделе «Настройки». Все действия, выполненные с использованием действующего токена в пределах выданных прав (read / write), считаются совершёнными от вашего имени.',
                    ],
                },
                {
                    heading: '3. Допустимое использование',
                    body: [
                        'Запрещается использовать сервис для нарушения законодательства, попыток обхода ограничений доступа, перегрузки инфраструктуры, а также массового сканирования доменов в злонамеренных целях.',
                        'Поля «URL» и «Логин» предназначены исключительно для справочных заметок. Не сохраняйте в сервисе пароли, приватные ключи, seed-фразы, данные банковских карт и иные критичные секреты.',
                    ],
                },
                {
                    heading: '4. Ограничение ответственности',
                    body: [
                        'Сервис PayDayIT предоставляется по принципу «как есть» (as is) без каких-либо явных или подразумеваемых гарантий бесперебойной работы.',
                        'PayDayIT является вспомогательным инструментом уведомлений и не осуществляет автоматическую оплату ваших сервисов. Ответственность за своевременное продление доменов, серверов, подписок и контроль фактических сроков у провайдеров полностью лежит на пользователе.',
                        'Доставка уведомлений зависит от доступности платформы Telegram, а точность автоматической проверки доменов — от корректности и доступности внешних RDAP/WHOIS-серверов и курсов валют.',
                    ],
                },
                {
                    heading: '5. Добровольная поддержка и изменения условий',
                    body: [
                        'Базовый функционал PayDayIT предоставляется бесплатно. Любые переводы через кнопку поддержки проекта являются добровольными пожертвованиями на развитие сервиса, не являются оплатой услуг и не подлежат возврату.',
                        'Сервис PayDayIT оставляет за собой право обновлять функциональность и настоящие Условия. Актуальная редакция всегда доступна в разделе «Настройки».',
                    ],
                },
            ],
        },
        privacy: {
            title: 'Политика конфиденциальности PayDayIT',
            updatedAt: 'Редакция от 10.12.2026',
            intro: 'Сервис PayDayIT уважает вашу конфиденциальность и обрабатывает только минимально необходимый объём данных для корректной работы трекера сроков оплаты и уведомлений.',
            sections: [
                {
                    heading: '1. Какие данные обрабатываются',
                    body: [
                        'Идентификатор аккаунта Telegram (Telegram ID), выбранный язык интерфейса и основная валюта отображения.',
                        'Данные о сервисах, которые вы добавляете самостоятельно: название, категория, дата окончания, стоимость, валюта, ссылка или провайдер, необязательный логин/метка, статус архивации.',
                        'Метаданные персональных API-токенов: название токена, префикс, область прав, срок действия, дата последнего использования и криптографический хеш SHA-256 (сам токен в открытом виде на сервере не хранится).',
                    ],
                },
                {
                    heading: '2. Цели обработки данных',
                    body: [
                        'Отображение дашборда, списка, календаря и сводки расходов в выбранной валюте.',
                        'Отправка автоматических напоминаний о приближающихся сроках оплаты через Telegram-бота.',
                        'Предоставление авторизованного доступа к вашим записям через REST API и MCP по созданным вами токенам.',
                    ],
                },
                {
                    heading: '3. Безопасность и изоляция данных',
                    body: [
                        'Доступ к данным строго изолирован на уровне базы данных с помощью механизма PostgreSQL Row-Level Security (RLS) — каждый запрос выполняется исключительно в контексте вашего аккаунта.',
                        'Передача данных между клиентом, сервером и MCP-интерфейсом защищена шифрованием HTTPS/TLS. Авторизация в Mini App проверяется криптографической подписью Telegram initData.',
                    ],
                },
                {
                    heading: '4. Взаимодействие с внешними сервисами',
                    body: [
                        'PayDayIT не продаёт и не передаёт ваши персональные данные рекламным сетям или третьим лицам.',
                        'Для доставки уведомлений используется Telegram Bot API. При функции автопоиска доменов на публичные серверы RDAP/WHOIS передаётся только имя проверяемого домена без привязки к вашему аккаунту. Курсы валют загружаются обезличенно из открытого API.',
                    ],
                },
                {
                    heading: '5. Хранение и удаление данных',
                    body: [
                        'Вы можете в любой момент отредактировать, перенести в архив или безвозвратно удалить любой сервис, а также отозвать любой API-токен прямо в интерфейсе PayDayIT.',
                        'Для полного удаления учётной записи и всех связанных данных обратитесь через кнопку «Написать в поддержку» в разделе «Настройки».',
                    ],
                },
            ],
        },
    },
    en: {
        terms: {
            title: 'PayDayIT Terms of Service',
            updatedAt: 'Last updated: Dec 10, 2026',
            intro: 'These Terms of Service govern your access to and use of the PayDayIT service (Telegram Mini App, Telegram bot, REST API, and MCP interface). By using PayDayIT, you agree to these terms.',
            sections: [
                {
                    heading: '1. Service Description',
                    body: [
                        'PayDayIT is an informational utility for tracking renewal dates of servers, domains, SSL certificates, hosting, VPNs, AI tools, and SaaS subscriptions.',
                        'The service provides an asset list, renewal calendar, multi-currency totals, domain expiration lookup via public RDAP/WHOIS protocols, automated Telegram reminders, and optional personal API tokens for AI agents.',
                    ],
                },
                {
                    heading: '2. Account & API Tokens',
                    body: [
                        'Authentication is handled through your Telegram account. You are solely responsible for maintaining the security of your Telegram account and any personal API tokens you generate.',
                        'If a token is compromised, revoke it immediately in Settings. Any action performed with an active token within its granted scope (read / write) is treated as authorized by you.',
                    ],
                },
                {
                    heading: '3. Acceptable Use',
                    body: [
                        'You agree not to use PayDayIT for unlawful activities, attempts to bypass security controls, abusive traffic, or malicious domain scanning.',
                        'The URL and Login fields are intended strictly for reference notes. Do not store passwords, private keys, seed phrases, payment card numbers, or other sensitive credentials in PayDayIT.',
                    ],
                },
                {
                    heading: '4. Disclaimer & Limitation of Liability',
                    body: [
                        'PayDayIT is provided on an "as is" and "as available" basis without warranties of any kind.',
                        'PayDayIT is a reminder assistant and does not process automatic renewals or payments on your behalf. You remain solely responsible for renewing your domains, servers, and subscriptions on time directly with your providers.',
                        'Notification delivery depends on Telegram platform availability, and domain lookup accuracy depends on third-party RDAP/WHOIS servers and exchange-rate feeds.',
                    ],
                },
                {
                    heading: '5. Voluntary Donations & Updates',
                    body: [
                        'Core PayDayIT functionality is provided free of charge. Any contribution sent via the support button is a voluntary, non-refundable donation toward project development.',
                        'PayDayIT may update its features and these Terms at any time. The latest version is always available in Settings.',
                    ],
                },
            ],
        },
        privacy: {
            title: 'PayDayIT Privacy Policy',
            updatedAt: 'Last updated: Dec 10, 2026',
            intro: 'PayDayIT respects your privacy and collects only the minimal data required to operate the renewal tracker and send you notifications.',
            sections: [
                {
                    heading: '1. Data We Process',
                    body: [
                        'Your Telegram account identifier (Telegram ID), preferred interface language, and primary display currency.',
                        'Service records you choose to enter: name, category, expiration date, price, currency, reference URL or provider name, optional login label, and archive status.',
                        'Personal API token metadata: token name, prefix, permission scope, expiration date, last-used timestamp, and a SHA-256 cryptographic hash (raw tokens are never stored on the server).',
                    ],
                },
                {
                    heading: '2. How Data Is Used',
                    body: [
                        'Rendering your dashboard, list, renewal calendar, and currency-converted expense totals.',
                        'Delivering scheduled renewal reminders via the Telegram bot.',
                        'Providing authenticated REST API and MCP access exclusively to your own records via tokens you create.',
                    ],
                },
                {
                    heading: '3. Security & Data Isolation',
                    body: [
                        'Account data is strictly isolated at the database level using PostgreSQL Row-Level Security (RLS), ensuring every query executes only within your own account context.',
                        'All traffic between the app, API, and MCP endpoint is encrypted via HTTPS/TLS. Mini App sessions are verified using Telegram cryptographic initData signatures.',
                    ],
                },
                {
                    heading: '4. Third-Party Services',
                    body: [
                        'PayDayIT never sells or shares your personal data with advertisers or data brokers.',
                        'Telegram Bot API is used for authentication and reminders. Domain Auto Scan sends only the queried domain name to public RDAP/WHOIS servers without linking it to your identity. Exchange rates are fetched anonymously from a public API.',
                    ],
                },
                {
                    heading: '5. Data Retention & Deletion',
                    body: [
                        'You can edit, archive, or permanently delete any service and revoke any API token at any time directly inside PayDayIT.',
                        'To request complete deletion of your account and all associated records, contact us via the "Contact Support" button in Settings.',
                    ],
                },
            ],
        },
    },
};
