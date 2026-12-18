/**
 * Expense Tracker — Frontend Application
 * --------------------------------------------------------------------------
 * Communicates with the Spring Boot REST API (/api/expenses) using the
 * browser's Fetch API over the same origin (no CORS configuration needed).
 */

'use strict';

/* ==========================================================================
   1. Configuration & Constants
   ========================================================================== */

const API_BASE_URL = '/api/expenses';

const CATEGORY_META = {
    Food: { icon: 'utensils', badgeClass: 'badge-food', color: '#10b981' },
    Travel: { icon: 'car', badgeClass: 'badge-travel', color: '#3b82f6' },
    Shopping: { icon: 'shopping-bag', badgeClass: 'badge-shopping', color: '#ec4899' },
    Education: { icon: 'book-open', badgeClass: 'badge-education', color: '#6366f1' },
    Health: { icon: 'heart-pulse', badgeClass: 'badge-health', color: '#ef4444' },
    Entertainment: { icon: 'film', badgeClass: 'badge-entertainment', color: '#8b5cf6' },
    Bills: { icon: 'receipt', badgeClass: 'badge-bills', color: '#f59e0b' },
    Other: { icon: 'tag', badgeClass: 'badge-other', color: '#64748b' }
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

/* ==========================================================================
   2. Application State
   ========================================================================== */

const state = {
    // Master list of all expenses from GET /api/expenses (used for dashboard stats & charts)
    allExpenses: [],
    // Currently visible list in the table (may come from GET /api/expenses/category/{category})
    categoryExpenses: [],
    // Total amount returned by GET /api/expenses/total
    totalExpenses: 0,
    // Active navigation view: 'dashboard' | 'transactions' | 'analytics'
    activeView: 'dashboard',
    // Active table filters
    selectedCategory: 'ALL',
    searchQuery: '',
    sortBy: 'date-desc',
    // Modal & submission state
    editingId: null,
    deletingId: null,
    isSubmitting: false,
    isDeleting: false,
    // Chart.js instances
    categoryChart: null,
    monthlyChart: null
};

/* ==========================================================================
   3. DOM References
   ========================================================================== */

const dom = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    sidebarCloseBtn: document.getElementById('sidebarCloseBtn'),
    navItems: document.querySelectorAll('.nav-item'),
    pageTitle: document.getElementById('pageTitle'),
    currentDate: document.getElementById('currentDate'),
    apiStatusDot: document.getElementById('apiStatusDot'),
    apiStatusText: document.getElementById('apiStatusText'),
    loadingBar: document.getElementById('loadingBar'),

    refreshBtn: document.getElementById('refreshBtn'),
    topAddExpenseBtn: document.getElementById('topAddExpenseBtn'),
    emptyAddBtn: document.getElementById('emptyAddBtn'),

    summarySection: document.getElementById('summarySection'),
    analyticsSection: document.getElementById('analyticsSection'),
    transactionsSection: document.getElementById('transactionsSection'),

    totalExpensesValue: document.getElementById('totalExpensesValue'),
    totalTransactionsValue: document.getElementById('totalTransactionsValue'),
    currentMonthValue: document.getElementById('currentMonthValue'),
    currentMonthLabel: document.getElementById('currentMonthLabel'),
    highestCategoryName: document.getElementById('highestCategoryName'),
    highestCategoryAmount: document.getElementById('highestCategoryAmount'),

    categoryChartContainer: document.getElementById('categoryChartContainer'),
    categoryChartCanvas: document.getElementById('categoryChart'),
    categoryChartEmpty: document.getElementById('categoryChartEmpty'),
    categoryBreakdownList: document.getElementById('categoryBreakdownList'),
    monthlyChartContainer: document.getElementById('monthlyChartContainer'),
    monthlyChartCanvas: document.getElementById('monthlyChart'),
    monthlyChartEmpty: document.getElementById('monthlyChartEmpty'),

    transactionsCountText: document.getElementById('transactionsCountText'),
    searchInput: document.getElementById('searchInput'),
    categoryFilter: document.getElementById('categoryFilter'),
    sortSelect: document.getElementById('sortSelect'),
    clearFiltersBtn: document.getElementById('clearFiltersBtn'),
    expenseTable: document.getElementById('expenseTable'),
    expenseTableBody: document.getElementById('expenseTableBody'),
    tableEmptyState: document.getElementById('tableEmptyState'),
    emptyStateTitle: document.getElementById('emptyStateTitle'),
    emptyStateMessage: document.getElementById('emptyStateMessage'),

    // Add / Edit Modal
    expenseModal: document.getElementById('expenseModal'),
    expenseModalTitle: document.getElementById('expenseModalTitle'),
    closeExpenseModalBtn: document.getElementById('closeExpenseModalBtn'),
    cancelExpenseModalBtn: document.getElementById('cancelExpenseModalBtn'),
    expenseForm: document.getElementById('expenseForm'),
    expenseId: document.getElementById('expenseId'),
    expenseTitle: document.getElementById('expenseTitle'),
    expenseAmount: document.getElementById('expenseAmount'),
    expenseCategory: document.getElementById('expenseCategory'),
    expenseDate: document.getElementById('expenseDate'),
    expenseDescription: document.getElementById('expenseDescription'),
    titleError: document.getElementById('titleError'),
    amountError: document.getElementById('amountError'),
    categoryError: document.getElementById('categoryError'),
    dateError: document.getElementById('dateError'),
    submitExpenseBtn: document.getElementById('submitExpenseBtn'),
    submitBtnSpinner: document.getElementById('submitBtnSpinner'),
    submitBtnText: document.getElementById('submitBtnText'),

    // Delete Confirmation Modal
    deleteModal: document.getElementById('deleteModal'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    deleteExpenseTitle: document.getElementById('deleteExpenseTitle'),
    deleteBtnSpinner: document.getElementById('deleteBtnSpinner'),
    deleteBtnText: document.getElementById('deleteBtnText'),

    toastContainer: document.getElementById('toastContainer')
};

/* ==========================================================================
   4. Utility Helpers
   ========================================================================== */

function formatCurrency(value) {
    const num = Number(value) || 0;
    return inrFormatter.format(num);
}

function getLocalDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatDisplayDate(dateString) {
    if (!dateString) return '—';
    const [year, month, day] = dateString.split('-').map(Number);
    if (!year || !month || !day) return dateString;
    const localDate = new Date(year, month - 1, day);
    return localDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
}

function setLoading(isLoading) {
    dom.loadingBar.classList.toggle('hidden', !isLoading);
}

function setApiStatus(connected) {
    dom.apiStatusDot.classList.toggle('error', !connected);
    dom.apiStatusText.textContent = connected ? 'Connected to API' : 'API unreachable';
}

function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
    }
}

/**
 * Translates Spring Boot HTTP status codes into user-friendly error messages.
 */
async function buildHttpError(response) {
    let serverMessage = '';
    try {
        const data = await response.json();
        serverMessage = data?.message || data?.error || '';
    } catch {
        // Response body may be empty or non-JSON
    }

    if (response.status === 400) {
        return new Error(serverMessage || 'Invalid expense data. Please check your inputs.');
    }
    if (response.status === 404) {
        return new Error(serverMessage || 'The requested expense record was not found.');
    }
    if (response.status >= 500) {
        return new Error('Server error occurred while communicating with the database.');
    }
    return new Error(serverMessage || `Request failed with status ${response.status}.`);
}

/* ==========================================================================
   5. API Communication Layer (Fetch API <-> Spring Boot REST Controller)
   ========================================================================== */

/**
 * Retrieves all expenses from GET /api/expenses.
 */
async function fetchExpenses() {
    const response = await fetch(API_BASE_URL, {
        method: 'GET',
        headers: { Accept: 'application/json' }
    });

    if (!response.ok) {
        throw await buildHttpError(response);
    }

    const expenses = await response.json();
    return Array.isArray(expenses) ? expenses : [];
}

/**
 * Retrieves a single expense by ID from GET /api/expenses/{id}.
 */
async function fetchExpenseById(id) {
    const response = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' }
    });

    if (!response.ok) {
        throw await buildHttpError(response);
    }

    return await response.json();
}

/**
 * Retrieves the total expense sum from GET /api/expenses/total.
 */
async function fetchTotalExpenses() {
    const response = await fetch(`${API_BASE_URL}/total`, {
        method: 'GET',
        headers: { Accept: 'application/json' }
    });

    if (!response.ok) {
        throw await buildHttpError(response);
    }

    const total = await response.json();
    return Number(total) || 0;
}

/**
 * Creates a new expense via POST /api/expenses.
 * Note: No 'id' field is sent because MySQL/JPA generates it automatically.
 */
async function addExpense(expense) {
    const response = await fetch(API_BASE_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
        },
        body: JSON.stringify(expense)
    });

    if (!response.ok) {
        throw await buildHttpError(response);
    }

    return await response.json();
}

/**
 * Updates an existing expense via PUT /api/expenses/{id}.
 */
async function updateExpense(id, expense) {
    const response = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
        },
        body: JSON.stringify(expense)
    });

    if (!response.ok) {
        throw await buildHttpError(response);
    }

    return await response.json();
}

/**
 * Deletes an expense via DELETE /api/expenses/{id}.
 * Spring Boot returns 204 No Content with an empty body, so we do not call response.json().
 */
async function deleteExpense(id) {
    const response = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
        method: 'DELETE'
    });

    if (!response.ok) {
        throw await buildHttpError(response);
    }
}

/**
 * Filters expenses by category using GET /api/expenses/category/{category}.
 */
async function filterByCategory(category) {
    state.selectedCategory = category;

    if (category === 'ALL') {
        state.categoryExpenses = [...state.allExpenses];
        applyFiltersAndRender();
        return;
    }

    setLoading(true);
    try {
        const response = await fetch(`${API_BASE_URL}/category/${encodeURIComponent(category)}`, {
            method: 'GET',
            headers: { Accept: 'application/json' }
        });

        if (!response.ok) {
            throw await buildHttpError(response);
        }

        const filtered = await response.json();
        state.categoryExpenses = Array.isArray(filtered) ? filtered : [];
        applyFiltersAndRender();
    } catch (error) {
        showNotification(error.message || 'Failed to filter expenses by category.', 'error');
    } finally {
        setLoading(false);
    }
}

/* ==========================================================================
   6. Data Synchronization & Dashboard Calculations
   ========================================================================== */

/**
 * Reloads master expense data and total from Spring Boot, then updates
 * summary cards, charts, and the active transaction table view.
 */
async function loadDashboardData() {
    setLoading(true);
    try {
        const [expenses, total] = await Promise.all([
            fetchExpenses(),
            fetchTotalExpenses()
        ]);

        state.allExpenses = expenses;
        state.totalExpenses = total;
        setApiStatus(true);

        if (state.selectedCategory === 'ALL') {
            state.categoryExpenses = [...expenses];
        } else {
            const response = await fetch(
                `${API_BASE_URL}/category/${encodeURIComponent(state.selectedCategory)}`,
                { headers: { Accept: 'application/json' } }
            );
            state.categoryExpenses = response.ok ? await response.json() : [];
        }

        updateDashboard();
        updateCharts();
        applyFiltersAndRender();
    } catch (error) {
        setApiStatus(false);
        const message = error instanceof TypeError
            ? 'Unable to connect to the backend server. Please ensure Spring Boot is running.'
            : error.message;
        showNotification(message, 'error');
    } finally {
        setLoading(false);
    }
}

/**
 * Computes dashboard-wide summary statistics from state.allExpenses
 * and state.totalExpenses (independent of table search/category filters).
 */
function updateDashboard() {
    const expenses = state.allExpenses;

    // 1. Total Expenses (from /api/expenses/total)
    dom.totalExpensesValue.textContent = formatCurrency(state.totalExpenses);

    // 2. Total Transactions
    dom.totalTransactionsValue.textContent = String(expenses.length);

    // 3. Current Month Expenses
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    dom.currentMonthLabel.textContent = now.toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric'
    });

    const currentMonthTotal = expenses.reduce((sum, item) => {
        if (!item.date) return sum;
        const [y, m] = item.date.split('-').map(Number);
        if (y === currentYear && m === currentMonth) {
            return sum + (Number(item.amount) || 0);
        }
        return sum;
    }, 0);
    dom.currentMonthValue.textContent = formatCurrency(currentMonthTotal);

    // 4. Highest Spending Category
    if (expenses.length === 0) {
        dom.highestCategoryName.textContent = '—';
        dom.highestCategoryAmount.textContent = 'No expenses yet';
        return;
    }

    const totalsByCategory = {};
    for (const item of expenses) {
        const cat = item.category || 'Other';
        totalsByCategory[cat] = (totalsByCategory[cat] || 0) + (Number(item.amount) || 0);
    }

    let topCategory = '—';
    let topAmount = -1;
    for (const [cat, amount] of Object.entries(totalsByCategory)) {
        if (amount > topAmount) {
            topAmount = amount;
            topCategory = cat;
        }
    }

    dom.highestCategoryName.textContent = topCategory;
    dom.highestCategoryAmount.textContent = `${formatCurrency(topAmount)} total`;
}

/* ==========================================================================
   7. Analytics & Chart Rendering (Chart.js)
   ========================================================================== */

function updateCharts() {
    const expenses = state.allExpenses;
    const hasData = expenses.length > 0;

    // Group totals by category
    const categoryTotals = {};
    for (const item of expenses) {
        const cat = item.category || 'Other';
        categoryTotals[cat] = (categoryTotals[cat] || 0) + (Number(item.amount) || 0);
    }

    const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
    renderCategoryBreakdown(sortedCategories);

    // Toggle empty states
    dom.categoryChartContainer.classList.toggle('hidden', !hasData);
    dom.categoryChartEmpty.classList.toggle('hidden', hasData);
    dom.monthlyChartContainer.classList.toggle('hidden', !hasData);
    dom.monthlyChartEmpty.classList.toggle('hidden', hasData);

    // Destroy existing charts before recreating to prevent canvas reuse errors
    if (state.categoryChart) {
        state.categoryChart.destroy();
        state.categoryChart = null;
    }
    if (state.monthlyChart) {
        state.monthlyChart.destroy();
        state.monthlyChart = null;
    }

    if (!hasData || typeof window.Chart === 'undefined') {
        return;
    }

    // 1. Category-wise Doughnut Chart
    const catLabels = sortedCategories.map(([cat]) => cat);
    const catValues = sortedCategories.map(([, val]) => val);
    const catColors = catLabels.map((cat) => (CATEGORY_META[cat]?.color || '#64748b'));

    state.categoryChart = new window.Chart(dom.categoryChartCanvas, {
        type: 'doughnut',
        data: {
            labels: catLabels,
            datasets: [{
                data: catValues,
                backgroundColor: catColors,
                borderColor: '#ffffff',
                borderWidth: 2,
                hoverOffset: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '66%',
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label(context) {
                            const val = Number(context.raw) || 0;
                            const total = catValues.reduce((a, b) => a + b, 0);
                            const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
                            return ` ${context.label}: ${formatCurrency(val)} (${pct}%)`;
                        }
                    }
                }
            }
        }
    });

    // 2. Monthly Spending Bar Chart
    const monthlyTotals = {};
    for (const item of expenses) {
        if (!item.date) continue;
        const monthKey = item.date.slice(0, 7); // YYYY-MM
        monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + (Number(item.amount) || 0);
    }

    const sortedMonths = Object.keys(monthlyTotals).sort();
    const monthLabels = sortedMonths.map((ym) => {
        const [y, m] = ym.split('-').map(Number);
        return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
            month: 'short',
            year: 'numeric'
        });
    });
    const monthValues = sortedMonths.map((ym) => monthlyTotals[ym]);

    state.monthlyChart = new window.Chart(dom.monthlyChartCanvas, {
        type: 'bar',
        data: {
            labels: monthLabels,
            datasets: [{
                label: 'Monthly Spending',
                data: monthValues,
                backgroundColor: '#10b981',
                hoverBackgroundColor: '#059669',
                borderRadius: 6,
                maxBarThickness: 44
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label(context) {
                            return ` Total: ${formatCurrency(context.raw)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#64748b', font: { size: 12 } }
                },
                y: {
                    beginAtZero: true,
                    grid: { color: '#f1f5f9' },
                    ticks: {
                        color: '#64748b',
                        font: { size: 12 },
                        callback(value) {
                            return `₹${Number(value).toLocaleString('en-IN')}`;
                        }
                    }
                }
            }
        }
    });
}

function renderCategoryBreakdown(sortedCategories) {
    dom.categoryBreakdownList.innerHTML = '';
    if (sortedCategories.length === 0) {
        return;
    }

    const total = sortedCategories.reduce((sum, [, amount]) => sum + amount, 0);

    for (const [category, amount] of sortedCategories) {
        const pct = total > 0 ? ((amount / total) * 100).toFixed(1) : '0.0';
        const color = CATEGORY_META[category]?.color || '#64748b';

        const li = document.createElement('li');
        li.className = 'breakdown-item';

        const left = document.createElement('div');
        left.className = 'breakdown-left';

        const dot = document.createElement('span');
        dot.className = 'breakdown-dot';
        dot.style.backgroundColor = color;

        const name = document.createElement('span');
        name.className = 'breakdown-name';
        name.textContent = category;

        left.append(dot, name);

        const right = document.createElement('div');
        right.className = 'breakdown-right';

        const amtSpan = document.createElement('span');
        amtSpan.className = 'breakdown-amount';
        amtSpan.textContent = formatCurrency(amount);

        const pctSpan = document.createElement('span');
        pctSpan.className = 'breakdown-percent';
        pctSpan.textContent = `${pct}%`;

        right.append(amtSpan, pctSpan);
        li.append(left, right);
        dom.categoryBreakdownList.appendChild(li);
    }
}

/* ==========================================================================
   8. Filtering, Sorting & Safe Table Rendering
   ========================================================================== */

function applyFiltersAndRender() {
    const query = state.searchQuery.trim().toLowerCase();
    let list = [...state.categoryExpenses];

    if (query) {
        list = list.filter((item) =>
            (item.title || '').toLowerCase().includes(query)
        );
    }

    list.sort((a, b) => {
        switch (state.sortBy) {
            case 'date-asc':
                return (a.date || '').localeCompare(b.date || '') || (a.id || 0) - (b.id || 0);
            case 'amount-desc':
                return (Number(b.amount) || 0) - (Number(a.amount) || 0);
            case 'amount-asc':
                return (Number(a.amount) || 0) - (Number(b.amount) || 0);
            case 'date-desc':
            default:
                return (b.date || '').localeCompare(a.date || '') || (b.id || 0) - (a.id || 0);
        }
    });

    renderExpenses(list);
}

/**
 * Renders expense rows using safe DOM methods (textContent) to prevent XSS.
 */
function renderExpenses(expenses) {
    dom.expenseTableBody.innerHTML = '';

    const count = expenses.length;
    dom.transactionsCountText.textContent = `Showing ${count} ${count === 1 ? 'expense' : 'expenses'}`;

    if (count === 0) {
        dom.expenseTable.classList.add('hidden');
        dom.tableEmptyState.classList.remove('hidden');

        const hasActiveFilter = state.selectedCategory !== 'ALL' || state.searchQuery.trim() !== '';
        dom.emptyStateTitle.textContent = hasActiveFilter
            ? 'No matching expenses found'
            : 'No expenses recorded yet';
        dom.emptyStateMessage.textContent = hasActiveFilter
            ? 'Try adjusting your search query or clearing the category filter.'
            : 'Start tracking your personal finances by adding your first expense.';
        dom.emptyAddBtn.classList.toggle('hidden', hasActiveFilter);
        refreshIcons();
        return;
    }

    dom.expenseTable.classList.remove('hidden');
    dom.tableEmptyState.classList.add('hidden');

    const fragment = document.createDocumentFragment();

    for (const expense of expenses) {
        const tr = document.createElement('tr');

        // Title
        const titleTd = document.createElement('td');
        titleTd.className = 'expense-title-cell';
        titleTd.textContent = expense.title || 'Untitled';

        // Category Badge
        const categoryTd = document.createElement('td');
        const badge = document.createElement('span');
        const meta = CATEGORY_META[expense.category] || CATEGORY_META.Other;
        badge.className = `category-badge ${meta.badgeClass}`;

        const badgeIcon = document.createElement('i');
        badgeIcon.setAttribute('data-lucide', meta.icon);
        badgeIcon.setAttribute('aria-hidden', 'true');

        const badgeText = document.createElement('span');
        badgeText.textContent = expense.category || 'Other';

        badge.append(badgeIcon, badgeText);
        categoryTd.appendChild(badge);

        // Amount
        const amountTd = document.createElement('td');
        amountTd.className = 'text-right expense-amount-cell';
        amountTd.textContent = formatCurrency(expense.amount);

        // Date
        const dateTd = document.createElement('td');
        dateTd.className = 'expense-date-cell';
        dateTd.textContent = formatDisplayDate(expense.date);

        // Description
        const descTd = document.createElement('td');
        descTd.className = 'expense-desc-cell';
        descTd.textContent = expense.description ? expense.description : '—';
        if (expense.description) {
            descTd.title = expense.description;
        }

        // Actions
        const actionsTd = document.createElement('td');
        actionsTd.className = 'text-right';

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'table-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'action-btn action-btn-edit';
        editBtn.setAttribute('aria-label', `Edit ${expense.title || 'expense'}`);
        editBtn.title = 'Edit expense';
        const editIcon = document.createElement('i');
        editIcon.setAttribute('data-lucide', 'pencil');
        editBtn.appendChild(editIcon);
        editBtn.addEventListener('click', () => handleEditClick(expense.id));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'action-btn action-btn-delete';
        deleteBtn.setAttribute('aria-label', `Delete ${expense.title || 'expense'}`);
        deleteBtn.title = 'Delete expense';
        const deleteIcon = document.createElement('i');
        deleteIcon.setAttribute('data-lucide', 'trash-2');
        deleteBtn.appendChild(deleteIcon);
        deleteBtn.addEventListener('click', () => openDeleteModal(expense));

        actionsWrap.append(editBtn, deleteBtn);
        actionsTd.appendChild(actionsWrap);

        tr.append(titleTd, categoryTd, amountTd, dateTd, descTd, actionsTd);
        fragment.appendChild(tr);
    }

    dom.expenseTableBody.appendChild(fragment);
    refreshIcons();
}

/* ==========================================================================
   9. Modals & Form Handling
   ========================================================================== */

function clearFormErrors() {
    dom.titleError.textContent = '';
    dom.amountError.textContent = '';
    dom.categoryError.textContent = '';
    dom.dateError.textContent = '';

    dom.expenseTitle.classList.remove('is-invalid');
    dom.expenseAmount.classList.remove('is-invalid');
    dom.expenseCategory.classList.remove('is-invalid');
    dom.expenseDate.classList.remove('is-invalid');
}

function openExpenseModal(expense = null) {
    clearFormErrors();
    dom.expenseForm.reset();

    if (expense) {
        state.editingId = expense.id;
        dom.expenseModalTitle.textContent = 'Edit Expense';
        dom.submitBtnText.textContent = 'Update Expense';
        dom.expenseId.value = expense.id;
        dom.expenseTitle.value = expense.title || '';
        dom.expenseAmount.value = expense.amount ?? '';
        dom.expenseCategory.value = expense.category || '';
        dom.expenseDate.value = expense.date || getLocalDateString();
        dom.expenseDescription.value = expense.description || '';
    } else {
        state.editingId = null;
        dom.expenseModalTitle.textContent = 'Add Expense';
        dom.submitBtnText.textContent = 'Save Expense';
        dom.expenseId.value = '';
        dom.expenseDate.value = getLocalDateString();
    }

    dom.expenseModal.classList.remove('hidden');
    dom.expenseTitle.focus();
}

function closeExpenseModal() {
    dom.expenseModal.classList.add('hidden');
    dom.expenseForm.reset();
    clearFormErrors();
    state.editingId = null;
}

function validateExpenseForm() {
    clearFormErrors();
    let isValid = true;

    const title = dom.expenseTitle.value.trim();
    const amountRaw = dom.expenseAmount.value.trim();
    const amount = Number(amountRaw);
    const category = dom.expenseCategory.value;
    const date = dom.expenseDate.value;

    if (!title) {
        dom.titleError.textContent = 'Expense title is required.';
        dom.expenseTitle.classList.add('is-invalid');
        isValid = false;
    }

    if (!amountRaw || Number.isNaN(amount) || amount <= 0) {
        dom.amountError.textContent = 'Amount must be greater than zero.';
        dom.expenseAmount.classList.add('is-invalid');
        isValid = false;
    }

    if (!category) {
        dom.categoryError.textContent = 'Please select a category.';
        dom.expenseCategory.classList.add('is-invalid');
        isValid = false;
    }

    if (!date) {
        dom.dateError.textContent = 'Please select a valid date.';
        dom.expenseDate.classList.add('is-invalid');
        isValid = false;
    }

    return isValid;
}

async function handleExpenseFormSubmit(event) {
    event.preventDefault();

    if (state.isSubmitting) {
        return;
    }

    if (!validateExpenseForm()) {
        return;
    }

    const payload = {
        title: dom.expenseTitle.value.trim(),
        amount: Number(Number(dom.expenseAmount.value).toFixed(2)),
        category: dom.expenseCategory.value,
        date: dom.expenseDate.value,
        description: dom.expenseDescription.value.trim()
    };

    state.isSubmitting = true;
    dom.submitExpenseBtn.disabled = true;
    dom.submitBtnSpinner.classList.remove('hidden');
    dom.submitBtnText.textContent = state.editingId ? 'Updating...' : 'Saving...';

    try {
        if (state.editingId !== null) {
            await updateExpense(state.editingId, payload);
            showNotification('Expense updated successfully.', 'success');
        } else {
            await addExpense(payload);
            showNotification('Expense added successfully.', 'success');
        }

        closeExpenseModal();
        await loadDashboardData();
    } catch (error) {
        const message = error instanceof TypeError
            ? 'Network error while saving expense.'
            : error.message;
        showNotification(message, 'error');
    } finally {
        state.isSubmitting = false;
        dom.submitExpenseBtn.disabled = false;
        dom.submitBtnSpinner.classList.add('hidden');
        dom.submitBtnText.textContent = state.editingId ? 'Update Expense' : 'Save Expense';
    }
}

async function handleEditClick(id) {
    setLoading(true);
    try {
        // Fetch fresh record from GET /api/expenses/{id}
        const expense = await fetchExpenseById(id);
        openExpenseModal(expense);
    } catch (error) {
        showNotification(error.message || 'Could not load expense details.', 'error');
    } finally {
        setLoading(false);
    }
}

function openDeleteModal(expense) {
    state.deletingId = expense.id;
    dom.deleteExpenseTitle.textContent = expense.title || 'this expense';
    dom.deleteModal.classList.remove('hidden');
    dom.confirmDeleteBtn.focus();
}

function closeDeleteModal() {
    dom.deleteModal.classList.add('hidden');
    state.deletingId = null;
}

async function handleConfirmDelete() {
    if (state.isDeleting || state.deletingId === null) {
        return;
    }

    state.isDeleting = true;
    dom.confirmDeleteBtn.disabled = true;
    dom.deleteBtnSpinner.classList.remove('hidden');
    dom.deleteBtnText.textContent = 'Deleting...';

    try {
        await deleteExpense(state.deletingId);
        closeDeleteModal();
        showNotification('Expense deleted successfully.', 'success');
        await loadDashboardData();
    } catch (error) {
        const message = error instanceof TypeError
            ? 'Network error while deleting expense.'
            : error.message;
        showNotification(message, 'error');
    } finally {
        state.isDeleting = false;
        dom.confirmDeleteBtn.disabled = false;
        dom.deleteBtnSpinner.classList.add('hidden');
        dom.deleteBtnText.textContent = 'Delete';
    }
}

/* ==========================================================================
   10. Navigation, Responsive Sidebar & Notifications
   ========================================================================== */

function setActiveView(view) {
    state.activeView = view;

    const titles = {
        dashboard: 'Dashboard',
        transactions: 'Transactions',
        analytics: 'Analytics'
    };
    dom.pageTitle.textContent = titles[view] || 'Dashboard';

    dom.navItems.forEach((btn) => {
        if (btn.dataset.view) {
            btn.classList.toggle('active', btn.dataset.view === view);
        }
    });

    if (view === 'dashboard') {
        dom.summarySection.classList.remove('hidden');
        dom.analyticsSection.classList.remove('hidden');
        dom.transactionsSection.classList.remove('hidden');
    } else if (view === 'transactions') {
        dom.summarySection.classList.add('hidden');
        dom.analyticsSection.classList.add('hidden');
        dom.transactionsSection.classList.remove('hidden');
    } else if (view === 'analytics') {
        dom.summarySection.classList.add('hidden');
        dom.analyticsSection.classList.remove('hidden');
        dom.transactionsSection.classList.add('hidden');
    }

    closeMobileSidebar();
}

function openMobileSidebar() {
    dom.sidebar.classList.add('open');
    dom.sidebarBackdrop.classList.add('open');
    dom.mobileMenuBtn.setAttribute('aria-expanded', 'true');
}

function closeMobileSidebar() {
    dom.sidebar.classList.remove('open');
    dom.sidebarBackdrop.classList.remove('open');
    dom.mobileMenuBtn.setAttribute('aria-expanded', 'false');
}

function showNotification(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');

    const iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    iconWrap.setAttribute('aria-hidden', 'true');

    const iconName = type === 'success'
        ? 'check-circle-2'
        : type === 'error'
            ? 'alert-circle'
            : 'info';

    const iconEl = document.createElement('i');
    iconEl.setAttribute('data-lucide', iconName);
    iconWrap.appendChild(iconEl);

    const msgEl = document.createElement('span');
    msgEl.className = 'toast-message';
    msgEl.textContent = message;

    toast.append(iconWrap, msgEl);
    dom.toastContainer.appendChild(toast);
    refreshIcons();

    setTimeout(() => {
        toast.remove();
    }, 4000);
}

/* ==========================================================================
   11. Event Listeners & Initialization
   ========================================================================== */

function bindEventListeners() {
    // Sidebar navigation
    dom.navItems.forEach((btn) => {
        btn.addEventListener('click', () => {
            if (btn.dataset.action === 'open-add-modal') {
                closeMobileSidebar();
                openExpenseModal();
                return;
            }
            if (btn.dataset.view) {
                setActiveView(btn.dataset.view);
            }
        });
    });

    // Mobile sidebar controls
    dom.mobileMenuBtn.addEventListener('click', openMobileSidebar);
    dom.sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
    dom.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

    // Topbar & empty state actions
    dom.refreshBtn.addEventListener('click', loadDashboardData);
    dom.topAddExpenseBtn.addEventListener('click', () => openExpenseModal());
    dom.emptyAddBtn.addEventListener('click', () => openExpenseModal());

    // Search, category filter, and sort
    dom.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        applyFiltersAndRender();
    });

    dom.categoryFilter.addEventListener('change', (e) => {
        filterByCategory(e.target.value);
    });

    dom.sortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        applyFiltersAndRender();
    });

    dom.clearFiltersBtn.addEventListener('click', () => {
        state.searchQuery = '';
        state.sortBy = 'date-desc';
        dom.searchInput.value = '';
        dom.categoryFilter.value = 'ALL';
        dom.sortSelect.value = 'date-desc';
        filterByCategory('ALL');
    });

    // Expense modal
    dom.expenseForm.addEventListener('submit', handleExpenseFormSubmit);
    dom.closeExpenseModalBtn.addEventListener('click', closeExpenseModal);
    dom.cancelExpenseModalBtn.addEventListener('click', closeExpenseModal);
    dom.expenseModal.addEventListener('click', (e) => {
        if (e.target === dom.expenseModal) {
            closeExpenseModal();
        }
    });

    // Delete modal
    dom.confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
    dom.closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    dom.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    dom.deleteModal.addEventListener('click', (e) => {
        if (e.target === dom.deleteModal) {
            closeDeleteModal();
        }
    });

    // Keyboard Escape to close modals/sidebar
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (!dom.expenseModal.classList.contains('hidden')) {
                closeExpenseModal();
            } else if (!dom.deleteModal.classList.contains('hidden')) {
                closeDeleteModal();
            } else if (dom.sidebar.classList.contains('open')) {
                closeMobileSidebar();
            }
        }
    });
}

function init() {
    dom.currentDate.textContent = new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    bindEventListeners();
    refreshIcons();
    loadDashboardData();
}

document.addEventListener('DOMContentLoaded', init);
