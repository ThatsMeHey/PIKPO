import { createRouter, createWebHashHistory } from 'vue-router';
import { getToken } from './api';
import LoginView from './views/LoginView.vue';
import GroupsView from './views/GroupsView.vue';
import GroupNewView from './views/GroupNewView.vue';
import GroupView from './views/GroupView.vue';
import ExpenseAddView from './views/ExpenseAddView.vue';
import ExpenseView from './views/ExpenseView.vue';
import ReceiptView from './views/ReceiptView.vue';
import BalancesView from './views/BalancesView.vue';
import JoinView from './views/JoinView.vue';

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/groups' },
    { path: '/login', component: LoginView, meta: { public: true } },
    { path: '/groups', component: GroupsView },
    { path: '/groups/new', component: GroupNewView },
    { path: '/groups/:id', component: GroupView },
    { path: '/groups/:id/add', component: ExpenseAddView },
    { path: '/groups/:id/expense/:expenseId', component: ExpenseView },
    { path: '/groups/:id/receipt/:kind', component: ReceiptView },
    { path: '/groups/:id/balances', component: BalancesView },
    { path: '/join/:token', component: JoinView },
  ],
});

router.beforeEach((to) => {
  const token = getToken();
  if (!to.meta.public && !token) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (to.path === '/login' && token) {
    return '/groups';
  }
});

export default router;