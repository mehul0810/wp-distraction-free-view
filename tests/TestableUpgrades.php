<?php
/**
 * Upgrade runner with an in-memory lock for unit tests.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests;

use WPDFV\Admin\Upgrades;

class TestableUpgrades extends Upgrades {
	protected function acquire_settings_lock() {
		if ( ! empty( $GLOBALS['wpdfv_test_settings_lock'] ) ) {
			return false;
		}
		$GLOBALS['wpdfv_test_settings_lock'] = true;
		return 'test-lock';
	}

	protected function release_settings_lock( $token ) {
		$GLOBALS['wpdfv_test_settings_lock'] = false;
	}
}
