<?php
/**
 * Reader text regression tests.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests;

use PHPUnit\Framework\TestCase;
use WPDFV\Includes\Content;
use WPDFV\Includes\Reader;

class ReaderTextTest extends TestCase {
	public function test_reading_time_preserves_block_boundaries_and_escaped_code() {
		$paragraphs = str_repeat( '<p>word</p>', 210 );
		$code       = '<p>' . str_repeat( '&lt;sample&gt; ', 210 ) . '</p>';

		foreach ( [ $paragraphs, $code ] as $html ) {
			$text = Content::get_visible_text( $html );
			$this->assertSame( 2, Reader::calculate_plain_text_reading_time( $text ) );
			$this->assertSame( 2, Reader::calculate_reading_time( $html ) );
		}
	}

	public function test_visible_text_preserves_inline_words_and_multilingual_text() {
		$html = '<p>inter<strong>connected</strong> text</p><p>読書</p>';
		$this->assertSame( 'interconnected text 読書', Content::get_visible_text( $html ) );
	}
}
