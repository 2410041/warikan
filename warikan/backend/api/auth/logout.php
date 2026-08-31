<?php
/**
 * POST /api/auth/logout
 * アカウント全体のログイン状態を破棄する。
 */

logout_user();

json_ok(['success' => true]);
