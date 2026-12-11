export const dictionary = {
    en: {
        nav: {
            add: "Add",
            dashboard: "Dashboard",
            calendar: "Calendar",
            list: "List",
            settings: "Settings"
        },
        dashboard: {
            title: "Infrastructure",
            monitoring: "Monitoring {{count}} active assets",
            addService: "Add Service",
            liveSystem: "LIVE SYSTEM"
        },
        addService: {
            title: "Add New Service",
            modeManual: "Manual",
            modeAuto: "Auto Scan",
            bulkInstructions: "Enter one or more domains or paste text from your registrar panel. We will automatically find expiration dates.",
            bulkPlaceholder: "Paste text or domains here...",
            lookup: "Scan Domains",
            analyzing: "Scanning & looking up data...",
            foundCount: "Found {{count}} domains",
            saveFound: "Add / update ({{count}})",
            noDomainsFound: "No domains found in text",
            lookupError: "Could not scan domains. Please check your connection and try again.",
            clear: "Clear",
            systemSync: "System synchronized",
            domain: "Domain",
            registrar: "Registrar",
            statusFound: "Found",
            statusNotFound: "Not Found",
            previewCreated: "Will be added: {{count}}",
            previewUpdated: "Will be updated: {{count}}",
            previewUnchanged: "Unchanged: {{count}}",
            previewNotFound: "Not found: {{count}}",
            previewCreatedTag: "New",
            previewUpdatedTag: "Updated",
            previewUnchangedTag: "Same",
            previewNotFoundTag: "Missing",
            nameDetails: "Service Name",
            namePlaceholder: "e.g. AWS Production",
            category: "Category",
            selectCategory: "Select a category",
            date: "End Date",
            price: "Price",
            url: "URL",
            urlPlaceholder: "https://... or provider name",
            login: "Login",
            loginPlaceholder: "username@email.com",
            cancel: "Cancel",
            back: "Back",
            finish: "Finish",
            categories: {
                server: "Server / VPS",
                domain: "Domain",
                saas: "SaaS Subscription",
                ssl: "SSL Certificate",
                hosting: "Hosting",
                vpn: "VPN",
                ai: "AI Service",
                other: "Other"
            },
            success: "Service added successfully!",
            error: "Failed to add service",
            saving: "Saving...",
            fillRequiredFields: "Please fill in all mandatory fields to continue"
        },
        settings: {
            title: "Settings",
            preferences: "Preferences",
            currencyLabel: "Currency",
            telegramAlerts: "Telegram Alerts",
            testButton: "Test",
            testSent: "Test alert sent to Telegram",
            testFailed: "Could not send test alert",
            supportDevelopment: "Support the Service",
            donate: "Send Donation",
            faq: "FAQ",
            legal: "Legal",
            terms: "Terms of Service",
            privacy: "Privacy Policy",
            supportContact: "Support & Feedback",
            activeServices: "Active Services",
            footer: "Infrastructure Tracker",
            account: "Account",
            testNotification: "If you are seeing this message, it means your notifications are working correctly! ✅",
            legalDescription: "Terms of Service and Privacy Policy agreements.",
            supportDevelopmentDescription: "PayDayIT is a self-hosted infrastructure tracker. You can optionally configure a donation link in your deployment settings.",
            contactSupport: "Contact Support",
            agentTitle: "AI Agent / MCP & API",
            agentDescription: "Create a personal token scoped strictly to your account so AI agents (Antigravity, Claude, Cursor) can check, add, update, or archive your services.",
            agentCreateToken: "Create Token",
            agentTokenName: "Token Name",
            agentTokenNamePlaceholder: "e.g. Antigravity Mac",
            agentScopeLabel: "Access Scope",
            agentScopeWrite: "Read & Write (sync, edit, archive)",
            agentScopeRead: "Read Only (list & lookup)",
            agentExpiry: "Expiration",
            agentExpiryNever: "No expiration",
            agentExpiry90: "90 days",
            agentExpiry365: "1 year",
            agentCreateBtn: "Generate Token",
            agentTokenCreatedTitle: "Save Your Token",
            agentTokenCopyWarning: "Shown once. Store it safely — anyone with this token can access services within the chosen scope.",
            agentCopyToken: "Copy Token",
            agentCopied: "Copied",
            agentPromptTitle: "Ready Prompt for Any Agent",
            agentPromptHint: "Paste into Antigravity, Claude, Cursor, ChatGPT, or any AI agent — it already includes the MCP URL, your token, scope, and usage rules.",
            agentCopyPrompt: "Copy Agent Prompt",
            agentMcpConfigTitle: "MCP Config (Remote HTTP JSON)",
            agentCopyMcp: "Copy MCP Config",
            agentRevoke: "Revoke",
            agentRevokeConfirm: "Revoke this API token? Connected agents will immediately lose access.",
            agentNoTokens: "No active tokens yet",
            agentLastUsed: "Last used",
            agentNeverUsed: "Never used",
            agentLoadError: "Could not load tokens",
            faqItems: [
                {
                    q: "What is PayDayIT?",
                    a: "PayDayIT is a Telegram Mini App and bot for tracking expiration dates of servers/VPS, domains, SSL certificates, hosting, VPNs, AI tools, and SaaS subscriptions in one clean dashboard and calendar."
                },
                {
                    q: "How do I add a service or bulk-import domains?",
                    a: "Open the '+' tab in the bottom bar. Choose a category, enter the name and expiration date (defaults to next month on the same day), and optionally add price, URL, and login.\n\nFor domains, switch to 'Auto Scan' and paste a list of domains or raw text from your registrar — PayDayIT automatically checks RDAP/WHOIS, previews which domains are new or updated, and syncs them in one tap."
                },
                {
                    q: "How do Telegram notifications work?",
                    a: "The PayDayIT bot sends automated reminders 30, 7, and 1 day before expiration as well as on the due date. You can verify delivery anytime using the 'Test' button in Settings."
                },
                {
                    q: "How do currencies and conversion work?",
                    a: "You can record prices in RUB, USD, EUR, TRY, KZT, BYN, or AED. Exchange rates sync automatically every day, and dashboard/calendar totals are converted to your primary currency from Settings."
                },
                {
                    q: "How do I connect an AI agent (Antigravity, Claude, Cursor)?",
                    a: "In Settings → 'AI Agent / MCP & API', generate a personal token with Read Only or Read & Write scope. Copy the ready-made prompt (or Remote HTTP MCP JSON config) and paste it into your agent so it can check domains, list upcoming renewals, or update records for you."
                },
                {
                    q: "How is my data protected?",
                    a: "Mini App sessions are verified with Telegram HMAC signatures, personal API tokens are stored only as SHA-256 hashes and can be revoked instantly, and every database query is isolated to your account via PostgreSQL Row-Level Security (RLS). Never store passwords or bank card details in the login field."
                },
                {
                    q: "What is the difference between Archive and Delete?",
                    a: "Archiving moves a stopped server or subscription out of active totals, calendar, and reminders while preserving it in the 'Archive' tab (with 1-tap restore). Deleting removes the record permanently."
                },
                {
                    q: "Is PayDayIT free to use?",
                    a: "Yes, all core features are free. Voluntary donations help cover server costs and support ongoing development."
                }
            ]
        },
        serviceDetails: {
            editTitle: "Edit Service",
            edit: "Edit",
            archive: "Archive",
            restore: "Restore",
            archivedStatus: "In Archive",
            archiveError: "Failed to update archive status",
            deleteError: "Failed to delete service"
        },
        gatus: {
            monthlyCost: "Monthly Cost",
            nextRenewal: "Next Renewal"
        },
        errorBoundary: {
            title: "Something went wrong",
            description: "An unexpected interface error occurred. Try reloading this view.",
            retry: "Reload"
        },
        common: {
            confirmDelete: "Are you sure you want to permanently delete this service?",
            confirmArchive: "Move selected services to the archive? They will no longer appear in upcoming payments.",
            expired: "Expired",
            currentStatus: "Current Status",
            noServices: "No services found",
            noServicesDesc: "Start monitoring your digital assets and never miss an expiration date again.",
            assetsList: "Assets List",
            activeTab: "Active",
            archiveTab: "Archive",
            archivedEmpty: "Archive is empty",
            archivedEmptyDesc: "Stopped servers and old subscriptions you move to archive will be stored here.",
            archivedAt: "Archived",
            archiveSelected: "Archive",
            edit: "Edit",
            selectedCount: "{{count}} selected",
            deleteSelected: "Delete",
            bulkActionError: "Action failed. Please try again.",
            loadError: "Could not load services. Check your connection.",
            retry: "Try again",
            weekDays: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
            assets: "Assets",
            total: "total",
            days: "d",
        }
    },
    ru: {
        nav: {
            add: "Добавить",
            dashboard: "Дашборд",
            calendar: "Календарь",
            list: "Список",
            settings: "Настройки"
        },
        dashboard: {
            title: "Инфраструктура",
            monitoring: "Мониторинг {{count}} активов",
            addService: "Добавить",
            liveSystem: "LIVE SYSTEM"
        },
        addService: {
            title: "Новый сервис",
            modeManual: "Вручную",
            modeAuto: "Автопоиск",
            bulkInstructions: "Введите один или несколько доменов или вставьте текст из панели регистратора. Мы сами найдем даты окончания.",
            bulkPlaceholder: "Вставьте текст или список доменов сюда...",
            lookup: "Проверить домены",
            analyzing: "Сканируем и ищем данные...",
            foundCount: "Найдено {{count}} доменов",
            saveFound: "Добавить / обновить ({{count}})",
            noDomainsFound: "Домены в тексте не найдены",
            lookupError: "Не удалось проверить домены. Проверьте соединение и повторите попытку.",
            clear: "Очистить",
            systemSync: "Система синхронизирована",
            domain: "Домен",
            registrar: "Регистратор",
            statusFound: "Найдено",
            statusNotFound: "Не найден",
            previewCreated: "Добавится: {{count}}",
            previewUpdated: "Обновится: {{count}}",
            previewUnchanged: "Без изменений: {{count}}",
            previewNotFound: "Не найдено: {{count}}",
            previewCreatedTag: "Добавится",
            previewUpdatedTag: "Обновится",
            previewUnchangedTag: "Без изменений",
            previewNotFoundTag: "Не найден",
            nameDetails: "Название сервиса",
            namePlaceholder: "например AWS Production",
            category: "Категория",
            selectCategory: "Выберите категорию",
            categories: {
                server: "Сервер / VPS",
                domain: "Домен",
                saas: "SaaS Подписка",
                ssl: "SSL Сертификат",
                hosting: "Хостинг",
                vpn: "VPN",
                ai: "AI сервис",
                other: "Другое"
            },
            date: "Дата окончания",
            price: "Стоимость",
            url: "URL",
            urlPlaceholder: "https://... или название провайдера",
            login: "Логин",
            loginPlaceholder: "username@email.com",
            cancel: "Отмена",
            back: "Назад",
            finish: "Готово",
            success: "Успешно добавлено!",
            error: "Ошибка при добавлении",
            saving: "Сохранение...",
            fillRequiredFields: "Заполните обязательные поля, чтобы продолжить"
        },
        settings: {
            title: "Настройки",
            preferences: "Предпочтения",
            currencyLabel: "Валюта",
            telegramAlerts: "Telegram уведомления",
            testButton: "Тест",
            testSent: "Тестовое уведомление отправлено",
            testFailed: "Не удалось отправить тест",
            supportDevelopment: "Поддержать сервис",
            donate: "Отправить донат",
            faq: "Частые вопросы",
            legal: "Юр. документы",
            terms: "Условия использования",
            privacy: "Политика конфиденциальности",
            supportContact: "Поддержка и обратная связь",
            activeServices: "Активные сервисы",
            footer: "Система трекинга инфраструктуры",
            account: "Аккаунт",
            testNotification: "Если вы видите это сообщение, значит уведомления работают корректно! ✅",
            legalDescription: "Пользовательские соглашения и политика конфиденциальности.",
            supportDevelopmentDescription: "PayDayIT — это self-hosted трекер инфраструктуры. При желании вы можете указать ссылку для поддержки в настройках своего инстанса.",
            contactSupport: "Написать в поддержку",
            agentTitle: "ИИ-агент / MCP и API",
            agentDescription: "Персональный токен с доступом только к вашему аккаунту (RLS) для обновления серверов, подписок и архива через ИИ-агента.",
            agentCreateToken: "Создать токен",
            agentTokenName: "Название токена",
            agentTokenNamePlaceholder: "например Antigravity Mac",
            agentScopeLabel: "Права доступа",
            agentScopeWrite: "Чтение и запись (создание, правка, архив)",
            agentScopeRead: "Только чтение (просмотр и проверка доменов)",
            agentExpiry: "Срок действия",
            agentExpiryNever: "Бессрочный",
            agentExpiry90: "90 дней",
            agentExpiry365: "1 год",
            agentCreateBtn: "Сгенерировать токен",
            agentTokenCreatedTitle: "Сохраните токен",
            agentTokenCopyWarning: "Токен показывается один раз. Он даёт доступ к вашим сервисам в пределах выбранных прав.",
            agentCopyToken: "Скопировать токен",
            agentCopied: "Скопировано",
            agentPromptTitle: "Готовый промпт для любого агента",
            agentPromptHint: "Вставьте в Antigravity, Claude, Cursor, ChatGPT или любого другого агента — внутри уже подставлены адрес, токен, права и правила.",
            agentCopyPrompt: "Скопировать промпт",
            agentMcpConfigTitle: "Конфиг MCP (Remote HTTP JSON)",
            agentCopyMcp: "Скопировать MCP конфиг",
            agentRevoke: "Отозвать",
            agentRevokeConfirm: "Отозвать этот токен? Подключённые агенты сразу потеряют доступ.",
            agentNoTokens: "Активных токенов пока нет",
            agentLastUsed: "Использован",
            agentNeverUsed: "Не использовался",
            agentLoadError: "Не удалось загрузить токены",
            faqItems: [
                {
                    q: "Что такое PayDayIT?",
                    a: "PayDayIT — это Telegram Mini App и бот для учёта сроков оплаты серверов/VPS, доменов, SSL-сертификатов, хостинга, VPN, AI-инструментов и SaaS-подписок в едином дашборде и календаре."
                },
                {
                    q: "Как добавить сервис или массово загрузить домены?",
                    a: "Откройте вкладку «Добавить» (+) в нижнем меню, выберите категорию, укажите название и дату окончания (по умолчанию подставляется следующий месяц с тем же числом), а при желании — цену, URL и логин.\n\nДля категории «Домен» доступен режим «Автопоиск»: вставьте список доменов или текст из панели регистратора — PayDayIT сам проверит даты через RDAP/WHOIS, покажет превью новых и обновлённых доменов и сохранит их в один клик."
                },
                {
                    q: "Как работают Telegram-уведомления?",
                    a: "Бот PayDayIT автоматически присылает напоминания за 30, 7 и 1 день до окончания срока, а также в сам день оплаты. Работу уведомлений можно проверить в любой момент кнопкой «Тест» в Настройках."
                },
                {
                    q: "Какие валюты поддерживаются и как считается сумма?",
                    a: "Поддерживаются RUB, USD, EUR, TRY, KZT, BYN и AED. Курсы валют обновляются автоматически каждый день, а итоговые суммы на дашборде, в списке и календаре пересчитываются в вашу основную валюту из Настроек."
                },
                {
                    q: "Как подключить ИИ-агента (Antigravity, Claude, Cursor)?",
                    a: "В разделе «ИИ-агент / MCP и API» создайте персональный токен с правами «Только чтение» или «Чтение и запись». Скопируйте готовый промпт (или JSON-конфиг Remote MCP) и отправьте агенту — он сможет проверять домены, показывать ближайшие оплаты и обновлять записи."
                },
                {
                    q: "Как защищены мои данные?",
                    a: "Вход в Mini App подтверждается криптографической подписью Telegram initData, API-токены хранятся только в виде хеша SHA-256 и отзываются мгновенно, а доступ к записям строго изолирован на уровне PostgreSQL Row-Level Security (RLS). Не храните пароли и данные карт в поле логина."
                },
                {
                    q: "Чем «Архив» отличается от удаления?",
                    a: "Архивация убирает закрытый сервер или подписку из будущих платежей, сумм, календаря и напоминаний, но сохраняет историю во вкладке «Архив» с возможностью восстановления. Удаление стирает запись безвозвратно."
                },
                {
                    q: "Сервис бесплатный?",
                    a: "Да, весь основной функционал PayDayIT бесплатен. Добровольные донаты помогают оплачивать инфраструктуру и развивать проект."
                }
            ]
        },
        serviceDetails: {
            editTitle: "Редактировать",
            edit: "Изменить",
            archive: "В архив",
            restore: "Восстановить",
            archivedStatus: "В архиве",
            archiveError: "Не удалось обновить статус архива",
            deleteError: "Не удалось удалить сервис"
        },
        gatus: {
            monthlyCost: "В месяц",
            nextRenewal: "Ближайшее"
        },
        errorBoundary: {
            title: "Произошла ошибка",
            description: "Не удалось отобразить экран. Попробуйте перезагрузить.",
            retry: "Обновить"
        },
        common: {
            confirmDelete: "Вы уверены, что хотите навсегда удалить этот сервис?",
            confirmArchive: "Перенести выбранные сервисы в архив? Они перестанут отображаться в будущих платежах.",
            expired: "Просрочено",
            currentStatus: "Текущий статус",
            noServices: "Сервисы не найдены",
            noServicesDesc: "Начните мониторить свои цифровые активы и никогда не пропускайте даты истечения.",
            assetsList: "Список активов",
            activeTab: "Активные",
            archiveTab: "Архив",
            archivedEmpty: "Архив пуст",
            archivedEmptyDesc: "Серверы и подписки, которые вы больше не оплачиваете, можно переносить сюда для истории.",
            archivedAt: "В архиве с",
            archiveSelected: "В архив",
            edit: "Изм.",
            selectedCount: "Выбрано: {{count}}",
            deleteSelected: "Удалить",
            bulkActionError: "Не удалось выполнить действие. Попробуйте снова.",
            loadError: "Не удалось загрузить сервисы. Проверьте соединение.",
            retry: "Повторить",
            weekDays: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
            assets: "Активов",
            total: "всего",
            days: "д",
        }
    }
};

export type Language = 'en' | 'ru';
