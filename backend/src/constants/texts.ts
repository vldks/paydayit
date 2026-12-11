export const TEXTS = {
    "ru": {
        "links": {
            "donate": ""
        },
        "buttons": {
            "open_app": "🎛 Открыть Дашборд",
            "add_service": "➕ Добавить сервис",
            "list_services": "📋 Мои сервисы",
            "settings": "⚙️ Настройки",
            "help": "❓ Помощь",
            "faq": "📖 FAQ",
            "donate": "☕️ Поддержать проект",
            
            "main_menu": "🏠 Главное меню",
            "cancel": "❌ Отмена",
            "back": "« Назад",
            "skip": "⏭ Пропустить",

            "type_server": "🖥 Сервер / VPS",
            "type_domain": "🌐 Домен",
            "type_saas": "📦 SaaS / Подписка",
            "type_ai": "🤖 AI сервис",
            "type_ssl": "🔒 SSL Сертификат",
            "type_hosting": "🗄 Хостинг",
            "type_vpn": "🛡 VPN",
            "type_other": "📁 Другое",

            "edit": "✏️ Изменить",
            "delete": "🗑 Удалить",
            "confirm_delete": "Да, удалить",
            "archive": "🗄 В архив",
            "unarchive": "♻️ Восстановить",
            "view_archive": "🗄 Архив ({count})",
            "back_to_active": "📋 К активным",
            "prev_page": "⬅️ Назад",
            "next_page": "Вперёд ➡️",

            "snooze_1_day": "⏰ Напомнить завтра",
            "renew_1_month": "✅ Продлено (+1 мес)",
            "renew_1_year": "✅ Продлено (+1 год)",

            "change_lang": "🇬🇧 Switch to English",
            "change_currency": "💱 Сменить валюту",
            
            "support_start": "💬 Написать в поддержку",
            "support_end": "❌ Завершить диалог",
            "support_reply": "📝 Ответить",
            "add_found": "✅ Добавить найденные",
        },
        "messages": {
            "welcome": (
                "Привет! <b>PayDayIT</b> — трекер для тех, кто не хочет узнавать об истёкшем домене или отключённом ChatGPT в самый неподходящий момент.\n\n" +
                "Добавляй серверы, подписки и домены — напоминания придут в Telegram за 30, 7, 1 день и в день X. В дашборде — список, архив и календарь всех твоих сервисов.\n\n" +
                "Всё под контролем. Всегда.\n\n" +
                "<i>Выберите действие в меню ниже:</i>"
            ),
            "help_text": (
                "<b>Как всё устроено:</b>\n" +
                "1. Нажми «Добавить сервис» и укажи дату следующей оплаты.\n" +
                "2. Я автоматически напомню за 30, 7, 1 день и в день X.\n" +
                "3. Управляй инфраструктурой через «Мои сервисы» или Web-дашборд.\n\n" +
                "Если остались вопросы, загляни в <b>FAQ</b> или напиши в <b>Поддержку</b>."
            ),
            "support_welcome": "Напишите ваш вопрос, проблему или предложение одним сообщением (можно прикрепить фото или файл). Мы ответим вам здесь же.\n\n<i>Для выхода из режима поддержки нажмите кнопку ниже.</i>",
            "support_sent": "✅ Ваше сообщение успешно отправлено поддержке. Ожидайте ответа.",
            "support_ended": "Диалог с поддержкой завершен. Вы вернулись в главное меню.",
            "support_reply_label": "⬆️ Ответ от службы поддержки",
            "support_unavailable": "Система поддержки временно недоступна.",
            "support_send_failed": "Не удалось отправить сообщение в поддержку. Попробуйте позже.",
            "faq_text": (
                "<b>Частые вопросы (FAQ)</b>\n\n" +
                "<b>🔐 Как работает авторизация в дашборде?</b>\n" +
                "Вход происходит автоматически через ваш Telegram-аккаунт (Telegram Mini Apps). Мы не используем традиционные связки логин/пароль, не храним их и технически не можем «сбросить» вам доступ. Ваш Telegram — это ваш единственный ключ.\n\n" +
                "<b>🔔 Когда приходят напоминания?</b>\n" +
                "Бот пришлет уведомление за 30, 7 и 1 день до даты окончания оплаты. И еще одно — в сам день X.\n\n" +
                "<b>📦 Что можно отслеживать?</b>\n" +
                "Всё, что требует регулярной оплаты: серверы (VPS/VDS), домены, SSL-сертификаты, VPN и любые SaaS-подписки (Figma, ChatGPT, GitHub Copilot и т.д.).\n\n" +
                "<b>💰 Это бесплатно?</b>\n" +
                "Да, базовый функционал полностью бесплатен. Но вы всегда можете поддержать разработку проекта."
            ),
            "donate_text": (
                "PayDayIT — независимый проект, который делается силами комьюнити.\n\n" +
                "Если бот спас твой сервер от даунтайма или просто делает жизнь чуть проще — " +
                "ты можешь поддержать нас. Это поможет стабильно оплачивать сервера проекта и выпускать новые фичи 🚀\n\n" +
                "<i>Нажми на кнопку ниже, чтобы перейти к донату:</i>"
            ),
            
            "cancelled": "Действие отменено. Вы вернулись в главное меню.",
            "error_generic": "Что-то пошло не так на нашей стороне. Возвращаемся в главное меню, попробуйте еще раз чуть позже.",
            "session_expired": "Сессия устарела. Начните заново из главного меню.",
            "not_found": "Сервис не найден.",

            "list_empty": "Пока нет активных сервисов. Самое время это исправить 👇",
            "list_header": "Активные сервисы:\n<i>Нажмите на нужный для управления.</i>",
            "archive_empty": "В архиве пока пусто.",
            "archive_header": "🗄 Архив сервисов:\n<i>Не отображаются в будущих платежах и напоминаниях.</i>",
            "archived_badge": "🗄 В архиве",
            "service_card": (
                "<b>{name}</b> ({type})\n" +
                "━━━━━━━━━━━━━━━━━━\n" +
                "⏳ <b>Оплата до:</b> {end_date} <i>({days_left})</i>\n" +
                "💵 <b>Стоимость:</b> {price}\n" +
                "🔗 <b>URL:</b> {url}\n" +
                "👤 <b>Логин:</b> <code>{login}</code>\n"
            ),
            "confirm_delete_msg": "Вы уверены, что хотите навсегда удалить этот сервис?",
            "deleted_toast": "Сервис «{name}» удалён.",
            "archived_toast": "Сервис «{name}» перенесён в архив.",
            "unarchived_toast": "Сервис «{name}» восстановлен.",
            "edit_via_app": "✏️ Для редактирования используйте Web-дашборд:",
            "searching_domains": "🔍 Ищу данные...",
            "no_domains_found": "🤔 Не удалось найти домены в тексте.",
            "domain_results_header": "<b>Результаты поиска:</b>\n\n",
            "bulk_summary": "🎉 Добавлено {created}, обновлено {updated}, без изменений {unchanged}.",
            "language_updated": "Язык изменён на Русский 🇷🇺",
            "select_currency": "Выберите основную валюту:",
            "currency_set": "Установлено: {currency}",
        },
        "settings": {
            "title": "⚙️ Настройки",
        },
        "common": {
            "days": "дн."
        },
        "wizard": {
            "ask_type": "Что будем отслеживать?",
            "ask_name": "Короткое и понятное название (например, <i>db-cluster-eu</i> или <i>figma</i>):",
            "ask_domains": "🌐 Введите один домен или список доменов (каждый с новой строки):\n\n<i>Я постараюсь автоматически найти дату окончания и регистратора.</i>",
            "ask_date": (
                "Когда следующая дата оплаты?\n\n" +
                "Формат: <b>ДД.ММ.ГГГГ</b> (например, <i>21.03.2026</i>):"
            ),
            "error_date_format": "Неверный формат или несуществующая дата. Пожалуйста, используйте ДД.ММ.ГГГГ.",
            "ask_url": "Ссылка на панель управления (или «Пропустить»):",
            "ask_login": "Логин или email от аккаунта (или «Пропустить»):",
            "ask_price": "Введите стоимость (например, 500) или нажмите «Пропустить»:",
            "ask_price_number": "Пожалуйста, введите корректное число.",
            "ask_currency": "Выберите валюту:",
            "cancel_hint": "\n\n<i>(или /cancel для отмены)</i>",
            "success_add": "🎉 Сервис <b>{name}</b> в базе!\nНапомним о продлении заранее.\n\n<i>Вы вернулись в главное меню.</i>",
        },
        "notifications": {
            "alert_30_days": "ℹ️ <b>Скоро оплата</b>\nЧерез 30 дней истекает <b>{name}</b> ({type}). Самое время запланировать продление.",
            "alert_7_days": "⚠️ <b>Осталась неделя</b>\nЧерез 7 дней истекает срок оплаты <b>{name}</b> ({type}). Проверьте привязанную карту или баланс.",
            "alert_1_day": "🚨 <b>Требует внимания!</b>\nЗавтра истекает <b>{name}</b> ({type}). Продлите сегодня, чтобы избежать приостановки работы.\n\n🔗 <b>Панель:</b> {url}\n👤 <b>Логин:</b> <code>{login}</code>",
            "alert_0_days": "💀 <b>Критично: Последний день</b>\nСегодня последний день оплаты <b>{name}</b> ({type}). Оплатите прямо сейчас!",

            "snoozed": "Принято. Напомню об этом завтра ⏰",
            "renewed": "Супер! Срок действия для <b>{name}</b> обновлен 🚀",
            "renewed_toast": "Продлено: {name}",
        },
        "commands": {
            "start": "Главное меню",
            "add": "Добавить сервис или домены",
            "list": "Мои сервисы и архив",
            "settings": "Валюта и язык",
            "support": "Написать в поддержку",
            "help": "Справка",
            "cancel": "Отменить текущее действие",
        }
    },
    "en": {
        "links": {
            "donate": ""
        },
        "buttons": {
            "open_app": "🎛 Open Dashboard",
            "add_service": "➕ Add Service",
            "list_services": "📋 My Services",
            "settings": "⚙️ Settings",
            "help": "❓ Help",
            "faq": "📖 FAQ",
            "donate": "☕️ Support Project",
            
            "main_menu": "🏠 Main Menu",
            "cancel": "❌ Cancel",
            "back": "« Back",
            "skip": "⏭ Skip",

            "type_server": "🖥 Server / VPS",
            "type_domain": "🌐 Domain",
            "type_saas": "📦 SaaS / Sub",
            "type_ai": "🤖 AI Service",
            "type_ssl": "🔒 SSL Certificate",
            "type_hosting": "🗄 Hosting",
            "type_vpn": "🛡 VPN",
            "type_other": "📁 Other",

            "edit": "✏️ Edit",
            "delete": "🗑 Delete",
            "confirm_delete": "Yes, delete",
            "archive": "🗄 Archive",
            "unarchive": "♻️ Restore",
            "view_archive": "🗄 Archive ({count})",
            "back_to_active": "📋 Active list",
            "prev_page": "⬅️ Prev",
            "next_page": "Next ➡️",

            "snooze_1_day": "⏰ Remind tomorrow",
            "renew_1_month": "✅ Renewed (+1 mo)",
            "renew_1_year": "✅ Renewed (+1 yr)",

            "change_lang": "🇷🇺 Переключить на Русский",
            "change_currency": "💱 Change Currency",
            
            "support_start": "💬 Contact Support",
            "support_end": "❌ End Dialog",
            "support_reply": "📝 Reply",
            "add_found": "✅ Add Found",
        },
        "messages": {
            "welcome": (
                "Hi! <b>PayDayIT</b> is a tracker for those who don't want to find out about an expired domain or disconnected ChatGPT at the worst possible moment.\n\n" +
                "Add your servers, subscriptions, and domains — you'll get Telegram alerts 30, 7, 1 day in advance and on due day. Use the dashboard for a full list, archive, and calendar.\n\n" +
                "Everything under control. Always.\n\n" +
                "<i>Select an action from the menu below:</i>"
            ),
            "help_text": (
                "<b>How it works:</b>\n" +
                "1. Tap «Add Service» and set its next billing date.\n" +
                "2. I will automatically alert you 30, 7, 1 day before and on the deadline.\n" +
                "3. Manage your stack via «My Services» or the Web Dashboard.\n\n" +
                "Check out the <b>FAQ</b> or contact <b>Support</b> if you have any questions."
            ),
            "support_welcome": "Write your question, issue, or suggestion in a single message (you can attach a photo or file). We will reply to you here.\n\n<i>To exit support mode, click the button below.</i>",
            "support_sent": "✅ Your message has been sent to support. Please wait for a reply.",
            "support_ended": "Support dialog ended. You are back in the main menu.",
            "support_reply_label": "⬆️ Reply from Support",
            "support_unavailable": "Support system is temporarily unavailable.",
            "support_send_failed": "Could not forward your message to support. Please try again later.",
            "faq_text": (
                "<b>Frequently Asked Questions (FAQ)</b>\n\n" +
                "<b>🔐 How does authorization work?</b>\n" +
                "Dashboard login is fully automated via your Telegram account (Telegram Mini Apps). We don't use, store, or have access to traditional passwords, meaning we can't «reset» your access. Your Telegram account is your only key.\n\n" +
                "<b>🔔 When do I get notified?</b>\n" +
                "You'll receive alerts 30, 7, and 1 day before the expiration date, plus a final heads-up on the exact day.\n\n" +
                "<b>📦 What can I track?</b>\n" +
                "Anything with an expiration date: servers (VPS/VDS), domains, SSL certificates, VPNs, and SaaS subscriptions (Figma, ChatGPT, GitHub Copilot, etc.).\n\n" +
                "<b>💰 Is it free?</b>\n" +
                "Yes, the core features are completely free. If you love the tool, you can support us with a donation."
            ),
            "donate_text": (
                "PayDayIT is an independent project built by and for the community.\n\n" +
                "If this bot saved your server from downtime or simply makes your life easier, " +
                "consider supporting us. It helps keep the servers running and funds new features 🚀\n\n" +
                "<i>Tap the button below to make a donation:</i>"
            ),
            
            "cancelled": "Action cancelled. You are back in the main menu.",
            "error_generic": "Something went wrong on our end. Returning to the main menu, please try again later.",
            "session_expired": "Session expired. Please start again from the main menu.",
            "not_found": "Service not found.",

            "list_empty": "No active services tracked yet. Let's fix that 👇",
            "list_header": "Active services:\n<i>Tap on an item to manage it.</i>",
            "archive_empty": "Archive is empty.",
            "archive_header": "🗄 Archived services:\n<i>Excluded from upcoming payments and reminders.</i>",
            "archived_badge": "🗄 Archived",
            "service_card": (
                "<b>{name}</b> ({type})\n" +
                "━━━━━━━━━━━━━━━━━━\n" +
                "⏳ <b>Renews on:</b> {end_date} <i>({days_left})</i>\n" +
                "💵 <b>Price:</b> {price}\n" +
                "🔗 <b>URL:</b> {url}\n" +
                "👤 <b>Login:</b> <code>{login}</code>\n"
            ),
            "confirm_delete_msg": "Are you sure you want to permanently delete this service?",
            "deleted_toast": "Service «{name}» deleted.",
            "archived_toast": "Service «{name}» moved to archive.",
            "unarchived_toast": "Service «{name}» restored.",
            "edit_via_app": "✏️ Use the Web Dashboard to edit:",
            "searching_domains": "🔍 Searching...",
            "no_domains_found": "🤔 No domains found in text.",
            "domain_results_header": "<b>Search results:</b>\n\n",
            "bulk_summary": "🎉 Added {created}, updated {updated}, unchanged {unchanged}.",
            "language_updated": "Language changed to English 🇬🇧",
            "select_currency": "Select primary currency:",
            "currency_set": "Set to {currency}",
        },
        "settings": {
            "title": "⚙️ Settings",
        },
        "common": {
            "days": "days"
        },
        "wizard": {
            "ask_type": "What are we tracking?",
            "ask_name": "Enter a clear, recognizable name (e.g., <i>db-cluster-eu</i> or <i>figma</i>):",
            "ask_domains": "🌐 Enter one or more domains (one per line):\n\n<i>I will try to automatically find the expiration date and registrar.</i>",
            "ask_date": (
                "When is the next billing date?\n\n" +
                "Format: <b>DD.MM.YYYY</b> (e.g., <i>21.03.2026</i>):"
            ),
            "error_date_format": "Invalid format or non-existent date. Please use DD.MM.YYYY.",
            "ask_url": "Control panel URL (or «Skip»):",
            "ask_login": "Account login or email (or «Skip»):",
            "ask_price": "Enter price (e.g. 10) or tap «Skip»:",
            "ask_price_number": "Please enter a valid number.",
            "ask_currency": "Select currency:",
            "cancel_hint": "\n\n<i>(or /cancel to abort)</i>",
            "success_add": "🎉 Service <b>{name}</b> added!\nWe'll remind you before it expires.\n\n<i>You are back in the main menu.</i>",
        },
        "notifications": {
            "alert_30_days": "ℹ️ <b>Upcoming Renewal</b>\nYour service <b>{name}</b> ({type}) expires in 30 days. Good time to plan the renewal.",
            "alert_7_days": "⚠️ <b>One Week Left</b>\nOnly 7 days left until <b>{name}</b> ({type}) expires. Please check your linked card or balance.",
            "alert_1_day": "🚨 <b>Action Required!</b>\nService <b>{name}</b> ({type}) expires tomorrow. Renew it today to avoid service interruption.\n\n🔗 <b>Panel:</b> {url}\n👤 <b>Login:</b> <code>{login}</code>",
            "alert_0_days": "💀 <b>Critical: Last Day</b>\nToday is the absolute last day to renew <b>{name}</b> ({type}). Act now!",

            "snoozed": "Got it. I'll remind you again tomorrow ⏰",
            "renewed": "Awesome! Expiration date for <b>{name}</b> updated 🚀",
            "renewed_toast": "Renewed: {name}",
        },
        "commands": {
            "start": "Main menu",
            "add": "Add service or domains",
            "list": "My services & archive",
            "settings": "Currency & language",
            "support": "Contact support",
            "help": "Help",
            "cancel": "Cancel current flow",
        }
    }
};

export function getText(lang: string | undefined, key: string, params?: Record<string, string>): string {
    const language = lang && (TEXTS as any)[lang] ? lang : "en";
    const keys = key.split('.');
    let result = (TEXTS as any)[language];

    for (const k of keys) {
        if (result && result[k] !== undefined) {
            result = result[k];
        } else {
            if (language !== "en") {
                return getText("en", key, params);
            }
            return key;
        }
    }

    if (typeof result !== 'string') return key;

    let text = result;
    if (params) {
        Object.entries(params).forEach(([paramKey, value]) => {
            text = text.replaceAll(`{${paramKey}}`, value ?? '—');
        });
    }

    return text;
}
